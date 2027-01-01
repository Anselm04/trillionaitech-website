// Only used in the domain rehearsal. The site serving this module must keep
// /index.html at the original shop and serve the new homepage at /.
import { previousBookmark } from './domain-plan.mjs';

let leaving = false;
function openBookmark(event) {
  const target = previousBookmark(location.pathname, location.hash, location.search);
  if (!target) return false;
  // A bookmark in an open tab can fire popstate before hashchange. Keep
  // the Flutter router from rewriting that fragment while the shop loads.
  event?.stopImmediatePropagation();
  if (!leaving) {
    leaving = true;
    location.replace(target);
  }
  return true;
}

if (!openBookmark()) {
  window.addEventListener('popstate', openBookmark, true);
  window.addEventListener('hashchange', openBookmark, true);
  window.addEventListener('pageshow', () => { leaving = false; });
  const script = document.createElement('script');
  script.src = 'flutter_bootstrap.js';
  script.async = true;
  document.head.appendChild(script);
}
