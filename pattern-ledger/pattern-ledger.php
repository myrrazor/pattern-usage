<?php
/**
 * Plugin Name: Pattern Usage
 * Description: Find posts and pages that use a synced pattern, including through other patterns.
 * Version: 1.1.0
 * Requires at least: 6.5
 * Requires PHP: 7.4
 * License: GPL-2.0-or-later
 */

namespace PatternLedger;

defined( 'ABSPATH' ) || exit;

const CAPABILITY = 'edit_others_posts';
const PAGE_SIZE = 50;
const MAX_CONTENT_BYTES = 1048576;

/** WordPress returns the full nested block tree, including groups and columns. */
function references( string $content ): array {
	$stack = parse_blocks( $content );
	$found = array();
	while ( $stack ) {
		$block = array_pop( $stack );
		$id = $block['attrs']['ref'] ?? null;
		if ( 'core/block' === $block['blockName'] && is_int( $id ) && $id > 0 ) {
			$found[ $id ] = true;
		}
		foreach ( $block['innerBlocks'] as $child ) {
			$stack[] = $child;
		}
	}
	$ids = array_keys( $found );
	sort( $ids, SORT_NUMERIC );
	return $ids;
}

function reference_key( string $content ): string {
	global $wp_version;
	return 'pattern_usage_refs_v1_' . $wp_version . '_' . hash( 'sha256', $content );
}

/** Cache the default parser's output. A custom parser can depend on the request. */
function cached_references( string $content, int &$reused ): array {
	if ( has_filter( 'block_parser_class' ) ) {
		return references( $content );
	}
	$key = reference_key( $content );
	$cached = get_transient( $key );
	if ( is_array( $cached ) ) {
		$valid = true;
		foreach ( $cached as $id ) {
			if ( ! is_int( $id ) || $id < 1 ) {
				$valid = false;
				break;
			}
		}
		if ( $valid ) {
			++$reused;
			return array_values( $cached );
		}
	}
	$ids = references( $content );
	set_transient( $key, $ids, DAY_IN_SECONDS );
	return $ids;
}

function documents( \WP_REST_Request $request ) {
	global $wpdb;
	// Read IDs before loading any content. Use a stable keyset even when rows
	// are private, unsynced, or skipped. The extra ID is only a lookahead.
	$ids = $wpdb->get_col(
		$wpdb->prepare(
			"SELECT ID FROM {$wpdb->posts}
			 WHERE ID > %d
			   AND post_type IN ('post','page','wp_block')
			   AND post_status IN ('publish','future','private','draft','pending')
			 ORDER BY ID ASC LIMIT %d",
			intval( $request['after'] ), PAGE_SIZE + 1
		)
	);
	if ( $wpdb->last_error ) {
		return new \WP_Error( 'ledger_query_failed', 'Could not read the next page of the index.', array( 'status' => 500 ) );
	}
	$more = count( $ids ) > PAGE_SIZE;
	$ids = array_slice( $ids, 0, PAGE_SIZE );
	$rows = array();
	$skipped = 0;
	$reused = 0;
	foreach ( $ids as $id ) {
		$post = get_post( $id );
		if ( ! $post || ! current_user_can( 'edit_post', $post->ID ) ) {
			continue;
		}
		if ( 'wp_block' === $post->post_type && 'unsynced' === get_post_meta( $post->ID, 'wp_pattern_sync_status', true ) ) {
			continue;
		}
		if ( strlen( $post->post_content ) > MAX_CONTENT_BYTES ) {
			++$skipped;
			continue;
		}
		$rows[] = array(
			'id'     => (int) $post->ID,
			'type'   => $post->post_type,
			'title'  => $post->post_title ?: sprintf( 'Untitled #%d', $post->ID ),
			'status' => $post->post_status,
			'editUrl' => get_edit_post_link( $post->ID, 'raw' ),
			'refs'   => cached_references( $post->post_content, $reused ),
		);
	}
	$response = rest_ensure_response(
		array(
			'rows' => $rows,
			'next' => $more ? intval( end( $ids ) ) : null,
			'skipped' => $skipped,
			'reused' => $reused,
		)
	);
	$response->header( 'Cache-Control', 'private, no-store' );
	return $response;
}

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'pattern-ledger/v1', '/documents',
			array(
				'methods' => \WP_REST_Server::READABLE,
				'callback' => __NAMESPACE__ . '\\documents',
				'permission_callback' => static function () {
					return current_user_can( CAPABILITY );
				},
				'args' => array(
					'after' => array(
						'default' => 0,
						'type' => 'integer',
						'minimum' => 0,
						'validate_callback' => 'rest_validate_request_arg',
					),
				),
			)
		);
	}
);

add_action(
	'admin_menu',
	function () {
		$hook = add_management_page( 'Pattern Usage', 'Pattern Usage', CAPABILITY, 'pattern-ledger', __NAMESPACE__ . '\\admin_page' );
		add_action( 'load-' . $hook, static function () {
			wp_enqueue_style( 'pattern-ledger', plugins_url( 'assets/style.css', __FILE__ ), array(), '1.1.0' );
		} );
	}
);

function admin_page() {
	if ( ! current_user_can( CAPABILITY ) ) {
		wp_die( 'You do not have permission to inspect this index.' );
	}
	?>
	<div class="wrap">
		<div id="pattern-ledger"
			data-endpoint="<?php echo esc_url( rest_url( 'pattern-ledger/v1/documents' ) ); ?>"
			data-nonce="<?php echo esc_attr( wp_create_nonce( 'wp_rest' ) ); ?>"
			data-site="<?php echo esc_attr( get_bloginfo( 'name', 'display' ) ); ?>">
			<p>Loading the pattern index…</p>
			<noscript>Enable JavaScript to inspect the pattern index.</noscript>
		</div>
	</div>
	<script type="module" src="<?php echo esc_url( add_query_arg( 'ver', '1.1.0', plugins_url( 'assets/main.js', __FILE__ ) ) ); ?>"></script>
	<?php
}
