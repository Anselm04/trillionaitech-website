/// Keyboard skip link for the flagship website.
///
/// The header holds the brand, navigation, search, appearance and language
/// controls, so a keyboard visitor had to tab through all of them before
/// reaching the page. [SkipToContent] puts one skip action first in the focus
/// order: it stays out of sight until it is focused, and activating it moves
/// focus past the header into the main content.
library;

import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

class SkipToContent extends StatefulWidget {
  const SkipToContent({
    super.key,
    required this.header,
    required this.child,
    required this.label,
  });

  /// The fixed header the skip action jumps over.
  final Widget header;

  /// The main content the skip action moves focus into. Expected to be the
  /// scrollable body of the page.
  final Widget child;

  /// The visible, already-localised label of the skip action.
  final String label;

  @override
  State<SkipToContent> createState() => _SkipToContentState();
}

class _SkipToContentState extends State<SkipToContent> {
  static const Color _gold = Color(0xffedbc57);
  static const Color _navy = Color(0xff061121);

  final FocusNode _skipNode = FocusNode(debugLabel: 'Skip to content');
  final FocusNode _headerNode = FocusNode(debugLabel: 'Header');
  final FocusNode _mainNode =
      FocusNode(debugLabel: 'Main content', skipTraversal: true);
  bool _focused = false;

  @override
  void dispose() {
    _skipNode.dispose();
    _headerNode.dispose();
    _mainNode.dispose();
    super.dispose();
  }

  void _skipToMain() {
    if (!mounted) return;
    if (_mainNode.context == null) return;
    _mainNode.requestFocus();
  }

  /// Once the skip action has put focus on the main area, the next Tab has to
  /// be routed by hand: the main node is skipped by the normal traversal order
  /// so that tabbing through the page is otherwise unchanged.
  KeyEventResult _handleMainKey(FocusNode node, KeyEvent event) {
    // Events bubble here from all controls. Only the landing point may
    // intercept Tab, otherwise every action would return to the first one.
    if (!node.hasPrimaryFocus) return KeyEventResult.ignored;
    if (event is! KeyDownEvent) return KeyEventResult.ignored;
    if (event.logicalKey != LogicalKeyboardKey.tab) {
      return KeyEventResult.ignored;
    }
    if (HardwareKeyboard.instance.isShiftPressed) {
      return KeyEventResult.ignored;
    }
    // A page with only text has no actions. Resume at the first header
    // action explicitly. nextFocus() from the skipped landing node wraps
    // back to the link itself on empty pages.
    final first = _firstActionable(_mainNode) ?? _firstActionable(_headerNode);
    if (first == null) return KeyEventResult.ignored;
    first.requestFocus();
    Scrollable.ensureVisible(first.context!);
    return KeyEventResult.handled;
  }

  FocusNode? _firstActionable(FocusNode region) {
    for (final FocusNode node in region.traversalDescendants) {
      if (node.context == null) continue;
      if (!node.canRequestFocus || node.skipTraversal) continue;
      return node;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final double screenWidth = MediaQuery.sizeOf(context).width;
    final double maxLabelWidth = math.max(120, math.min(360, screenWidth - 24));

    // Paint the link last to keep it above the header. Explicit ordering
    // keeps keyboard traversal independent of paint order and screen width.
    return FocusTraversalGroup(
      policy: OrderedTraversalPolicy(),
      child: Stack(
        fit: StackFit.expand,
        children: <Widget>[
          FocusTraversalOrder(
            order: const NumericFocusOrder(1),
            child: FocusTraversalGroup(
              child: Column(
                children: <Widget>[
                  Focus(
                    focusNode: _headerNode,
                    canRequestFocus: false,
                    skipTraversal: true,
                    child: widget.header,
                  ),
                  Expanded(
                    child: Focus(
                      focusNode: _mainNode,
                      skipTraversal: true,
                      onKeyEvent: _handleMainKey,
                      child: widget.child,
                    ),
                  ),
                ],
              ),
            ),
          ),
          Positioned(
            top: 0,
            left: 0,
            child: FocusTraversalOrder(
              order: const NumericFocusOrder(0),
              child: IgnorePointer(
                ignoring: !_focused,
                child: Opacity(
                  key: const ValueKey<String>('skip-to-content-visibility'),
                  opacity: _focused ? 1 : 0,
                  child: Material(
                    color: _gold,
                    elevation: 8,
                    clipBehavior: Clip.antiAlias,
                    borderRadius: const BorderRadius.only(
                      bottomRight: Radius.circular(12),
                    ),
                    child: ConstrainedBox(
                      constraints: BoxConstraints(maxWidth: maxLabelWidth),
                      child: TextButton(
                        focusNode: _skipNode,
                        onFocusChange: (bool focused) {
                          if (focused == _focused) return;
                          setState(() => _focused = focused);
                        },
                        onPressed: _skipToMain,
                        style: TextButton.styleFrom(
                          backgroundColor: _gold,
                          foregroundColor: _navy,
                          padding: const EdgeInsets.symmetric(
                            horizontal: 16,
                            vertical: 12,
                          ),
                          minimumSize: const Size(0, 44),
                          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          shape: const RoundedRectangleBorder(
                            borderRadius: BorderRadius.only(
                              bottomRight: Radius.circular(12),
                            ),
                          ),
                          textStyle: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        child: Text(widget.label, softWrap: true),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
