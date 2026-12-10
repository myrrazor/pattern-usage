<?php
/**
 * Integration check for an isolated, disposable WordPress installation.
 * Run: WP_ROOT=/path/to/test-site php tests/wordpress.php --disposable
 */
if ( PHP_SAPI !== 'cli' || ( $argv[1] ?? '' ) !== '--disposable' || ! getenv( 'WP_ROOT' ) ) {
	exit( "Supply WP_ROOT and --disposable for a disposable WordPress installation.\n" );
}
require getenv( 'WP_ROOT' ) . '/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/user.php';
if ( ! function_exists( '\\PatternLedger\\documents' ) ) {
	throw new RuntimeException( 'Activate the Pattern Usage plugin on the disposable site first.' );
}
function check( $condition, $description ) {
	if ( ! $condition ) {
		throw new RuntimeException( $description );
	}
	echo "PASS $description\n";
}
function response( $after = 0 ) {
	$request = new WP_REST_Request( 'GET', '/pattern-ledger/v1/documents' );
	$request->set_param( 'after', $after );
	return rest_do_request( $request );
}
$users = array();
$ids = array();
$created = function ( $type, $title, $content = '' ) use ( &$ids ) {
	$id = wp_insert_post( array( 'post_type' => $type, 'post_title' => $title, 'post_status' => 'publish', 'post_content' => $content ), true );
	if ( is_wp_error( $id ) ) {
		throw new RuntimeException( $id->get_error_message() );
	}
	$ids[] = $id;
	return $id;
};
try {
	wp_set_current_user( 0 );
	check( response()->get_status() === 401, 'anonymous session cannot read an index' );
	foreach ( array( 'author', 'editor' ) as $role ) {
		$id = wp_insert_user( array( 'user_login' => 'ledger-' . wp_generate_uuid4(), 'user_pass' => wp_generate_password(), 'role' => $role ) );
		if ( is_wp_error( $id ) ) { throw new RuntimeException( $id->get_error_message() ); }
		$users[] = $id;
		wp_set_current_user( $id );
		check( response()->get_status() === ( $role === 'author' ? 403 : 200 ), "$role route authorization" );
	}
	check( response( -1 )->get_status() === 400, 'invalid cursor rejected' );
	$pattern = $created( 'wp_block', 'Integration notice' );
	$ignored = $created( 'wp_block', 'Unsynced template' );
	update_post_meta( $ignored, 'wp_pattern_sync_status', 'unsynced' );
	$content = sprintf( '<!-- wp:group --><!-- wp:block {"ref":%d} /--><!-- wp:block {"ref":%d} /--><!-- /wp:group -->', $pattern, $pattern );
	$page = $created( 'page', 'Integration page', $content );
	$oversized = $created( 'post', 'Oversized document', str_repeat( 'a', 1048577 ) );
	$private_body = sprintf( '<!-- wp:block {"ref":%d} /--><!-- private fixture %d -->', $pattern, $pattern );
	$restricted = $created( 'post', 'Restricted document', $private_body );
	$deny_record = true;
	add_filter( 'map_meta_cap', static function ( $caps, $cap, $user, $args ) use ( $restricted, &$deny_record ) {
		return $deny_record && 'edit_post' === $cap && (int) ( $args[0] ?? 0 ) === $restricted ? array( 'do_not_allow' ) : $caps;
	}, 10, 4 );
	// Force at least one real page boundary in a fresh site.
	$fixture_ids = array();
	for ( $n = 0; $n < 51; $n++ ) {
		$body = sprintf( '<!-- wp:paragraph --><p>Issue %d, article %d</p><!-- /wp:paragraph -->', $pattern, $n ) . $content;
		$fixture_ids[] = $created( 'post', "Page boundary $n", $body );
	}
	$measure = static function () use ( $restricted ) {
		$cursor = $restricted;
		$parsed = 0;
		$refs = array();
		do {
			$batch = response( $cursor )->get_data();
			$parsed += count( $batch['rows'] ) - $batch['reused'];
			foreach ( $batch['rows'] as $row ) {
				$refs[ $row['id'] ] = $row['refs'];
			}
			$cursor = $batch['next'];
		} while ( null !== $cursor );
		return array( $parsed, $refs );
	};
	list( $cold, $initial ) = $measure();
	list( $warm, $repeat ) = $measure();
	check( 51 === $cold && 0 === $warm && $initial === $repeat, '51 unique WordPress bodies parse once, then a warm scan reuses all 51' );
	$changed_body = sprintf( '<!-- wp:block {"ref":%d} /--><!-- changed %d -->', $ignored, $pattern );
	wp_update_post( wp_slash( array( 'ID' => $fixture_ids[0], 'post_content' => $changed_body ) ) );
	list( $edited, $current ) = $measure();
	check( 1 === $edited && $current[ $fixture_ids[0] ] === array( $ignored ), 'one edit reparses one document and replaces its reference' );
	$key = \PatternLedger\reference_key( $changed_body );
	set_transient( $key, array( 'bad' ), DAY_IN_SECONDS );
	list( $repaired, $current ) = $measure();
	check( 1 === $repaired && $current[ $fixture_ids[0] ] === array( $ignored ), 'malformed cache entry is rebuilt from current content' );
	// Test an environment that can read the database but cannot retain a transient.
	delete_transient( $key );
	add_filter( 'pre_set_transient_' . $key, '__return_false' );
	list( $uncached, $current ) = $measure();
	remove_filter( 'pre_set_transient_' . $key, '__return_false' );
	check( 1 === $uncached && $current[ $fixture_ids[0] ] === array( $ignored ), 'failed cache storage leaves current references available' );
	$custom_parser = static function ( $parser ) { return $parser; };
	add_filter( 'block_parser_class', $custom_parser );
	list( $custom, $current ) = $measure();
	remove_filter( 'block_parser_class', $custom_parser );
	check( 51 === $custom && $current[ $fixture_ids[0] ] === array( $ignored ), 'request-specific parser hook bypasses shared cached data' );

	$seen = array();
	$skipped = 0;
	$pages = 0;
	$after = 0;
	do {
		$batch = response( $after )->get_data();
		foreach ( $batch['rows'] as $row ) {
			if ( isset( $seen[ $row['id'] ] ) || $row['id'] <= $after ) { throw new RuntimeException( 'Keyset overlap.' ); }
			$seen[ $row['id'] ] = $row;
		}
		$after = $batch['next'];
		$skipped += $batch['skipped'];
		++$pages;
	} while ( null !== $after );
	check( $pages >= 2, 'WordPress keyset pagination crosses page boundaries' );
	check( isset( $seen[ $pattern ] ) && $seen[ $page ]['refs'] === array( $pattern ), 'real WordPress parser resolves nested blocks and deduplicates' );
	check( ! isset( $seen[ $ignored ] ) && ! isset( $seen[ $restricted ] ), 'unsynced patterns and records denied by per-object capability are excluded' );
	check( $skipped >= 1 && ! isset( $seen[ $oversized ] ), 'oversized content is explicitly counted and omitted' );
	check( ! isset( $seen[ $page ]['content'] ) && $seen[ $page ]['editUrl'], 'API returns an editor link without raw body content' );
	$private_key = \PatternLedger\reference_key( $private_body );
	check( false === get_transient( $private_key ), 'denied content never populates the reference cache' );
	$deny_record = false;
	response( $restricted - 1 );
	check( array( $pattern ) === get_transient( $private_key ), 'authorized scan can cache the same document' );
	$deny_record = true;
	$recheck = response( $restricted - 1 )->get_data();
	check( ! in_array( $restricted, array_column( $recheck['rows'], 'id' ), true ), 'warm cache cannot override changed object permissions' );
} finally {
	wp_set_current_user( 0 );
	foreach ( $ids as $id ) { wp_delete_post( $id, true ); }
	foreach ( $users as $id ) { wp_delete_user( $id ); }
}
