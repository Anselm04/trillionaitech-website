// Only used in the domain rehearsal. The site serving this module must keep
// /index.html at the original shop and serve the new homepage at /.
import { previousBookmark } from './domain-plan.mjs';

const target = previousBookmark(location.pathname, location.hash, location.search);
if (target) {
  // Back should return to the page before the bookmark, without a bounce.
  location.replace(target);
} else {
  const script = document.createElement('script');
  script.src = 'flutter_bootstrap.js';
  script.async = true;
  document.head.appendChild(script);
}
