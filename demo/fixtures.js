// All names and content are fictional. Stored block markup matches post_content.
const ref = (id) => `<!-- wp:block {"ref":${id}} /-->`;
const group = (body) => `<!-- wp:group --><div class="wp-block-group">${body}</div><!-- /wp:group -->`;
const paragraph = (text) => `<!-- wp:paragraph --><p>${text}</p><!-- /wp:paragraph -->`;
const article = (id, title, status, content, type = 'post') => ({ id, title, status, content, type });
const pattern = (id, title, content) => article(id, title, 'publish', content, 'wp_block');

export const documents = [
  pattern(204, 'Harbor safety notice', paragraph('Check the tide tables before crossing.')),
  pattern(209, 'Field report footer', group(ref(204) + ref(217))),
  pattern(213, 'Weekend briefing', group(ref(209))),
  pattern(217, 'Membership invitation', paragraph('Support independent coastal reporting.')),
  article(311, 'A shore guide to the spring tides', 'publish', group(ref(204)), 'page'),
  article(312, 'Before the first ferry', 'publish', ref(209)),
  article(313, 'Crossing the western flats', 'publish', ref(204) + ref(204)),
  article(314, 'Harbor access and visitor information', 'publish', group(ref(204)), 'page'),
  article(315, 'Notes from the south pier', 'draft', ref(213)),
  article(316, 'The Sunday coast dispatch', 'future', group(ref(213))),
  article(317, 'When the gates reopen', 'publish', ref(204) + ref(209)),
  article(318, 'How our newsroom is funded', 'publish', ref(217), 'page'),
  article(319, 'A walk around the old light', 'publish', paragraph('Check the tide tables before crossing.'))
];
