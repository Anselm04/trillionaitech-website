import 'content.dart' show PublicMailbox;

// Non-browser builds keep the selectable address and copy action available.
const void Function(PublicMailbox)? openEmailApp = null;
