// Reads the receipt out of the enquiry endpoint's response.
//
// Pure Dart on purpose — no Flutter imports — so the rule can be tested and
// reused without a widget binding. The endpoint is
// `platform/flagship/server/api.ts`, and its success shape is the only thing
// this file accepts.

import 'dart:convert';

/// The validator `platform/flagship/server/api.ts` applies to a receipt before
/// it answers 202:
///
///     const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
///
/// Same anchors, same version nibble (`4`), same variant nibble (`[89ab]`) and
/// the same case-insensitivity. Because it is anchored, a receipt with
/// whitespace around it, a different version or variant, or the wrong length
/// does not match.
final RegExp _receiptUuid = RegExp(
  r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
  caseSensitive: false,
);

/// The receipt the server acknowledged, or `null` when it did not.
///
/// A receipt is confirmed only when all three hold:
///
///  * the status code is exactly 202 — the only success `api.ts` sends for a
///    recorded enquiry (409 is an idempotency conflict, 422 a rejected
///    enquiry, 503 an unconfirmed one);
///  * the body is a JSON object whose `status` is exactly `recorded`;
///  * `receipt` is a string matching the server's UUIDv4 pattern.
///
/// Anything else returns `null`: malformed JSON, a JSON array or scalar, a
/// missing or wrongly typed field, a receipt with whitespace around it, or a
/// different version or variant nibble. The caller therefore never shows
/// "Enquiry recorded" for a response the server did not actually confirm.
///
/// The receipt is returned exactly as the server sent it — the server's own
/// pattern is case-insensitive, so an uppercase hex receipt is still a receipt.
String? confirmedReceipt(int statusCode, String body) {
  if (statusCode != 202) return null;

  Object? decoded;
  try {
    decoded = jsonDecode(body);
  } on FormatException {
    return null;
  }

  if (decoded is! Map<String, dynamic>) return null;
  if (decoded['status'] != 'recorded') return null;

  final Object? receipt = decoded['receipt'];
  if (receipt is! String) return null;
  if (!_receiptUuid.hasMatch(receipt)) return null;

  return receipt;
}
