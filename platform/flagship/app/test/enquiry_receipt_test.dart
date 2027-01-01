// Tests for the enquiry receipt rule.
//
// `confirmedReceipt` is the single gate between the enquiry endpoint's response
// and the "Enquiry recorded" message a visitor sees. It must return the receipt
// only for the exact success shape `platform/flagship/server/api.ts` sends —
// HTTP 202 with `{receipt, status: 'recorded'}` and a UUIDv4 receipt — and null
// for everything else, so a 409 conflict, a 422 rejection, a 503 "unconfirmed"
// or a mangled body can never be shown as a recorded enquiry.

import 'package:flutter_test/flutter_test.dart';
import 'package:trillionai_flagship/enquiry_receipt.dart';

/// A receipt that satisfies the server's UUIDv4 pattern.
const String _valid = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';

/// The body the server sends on success, with [receipt] and [status] swapped in.
String _body(String receipt, {String status = 'recorded'}) =>
    '{"receipt":"$receipt","status":"$status"}';

void main() {
  group('confirmedReceipt returns the receipt', () {
    test('for the exact 202 response the server sends', () {
      expect(confirmedReceipt(202, _body(_valid)), _valid);
    });

    test('whatever order the JSON keys arrive in', () {
      expect(
        confirmedReceipt(202, '{"status":"recorded","receipt":"$_valid"}'),
        _valid,
      );
    });

    test('when the object carries extra fields', () {
      expect(
        confirmedReceipt(
          202,
          '{"receipt":"$_valid","status":"recorded","idempotent":true}',
        ),
        _valid,
      );
    });

    test('for uppercase hex, because the server regex is case-insensitive', () {
      const String upper = '3F2504E0-4F89-41D3-9A0C-0305E82C3301';
      expect(confirmedReceipt(202, _body(upper)), upper);
    });

    test('for every variant nibble the server accepts', () {
      for (final String variant in <String>['8', '9', 'a', 'b']) {
        final String receipt = '3f2504e0-4f89-41d3-${variant}a0c-0305e82c3301';
        expect(confirmedReceipt(202, _body(receipt)), receipt,
            reason: 'variant $variant');
      }
    });

    test('and returns the receipt alone, not the body', () {
      final String? result = confirmedReceipt(202, _body(_valid));
      expect(result, isNotNull);
      expect(result, isNot(contains('status')));
      expect(result, isNot(contains('{')));
    });
  });

  group('confirmedReceipt returns null for any other status code', () {
    const List<int> codes = <int>[
      0, 100, 200, 201, 203, 204, 301, 400, 403, 409, 413, 415, 422, 429, 500,
      503,
    ];
    for (final int code in codes) {
      test('HTTP $code', () {
        expect(confirmedReceipt(code, _body(_valid)), isNull);
      });
    }
  });

  group('confirmedReceipt returns null for a receipt that is not a UUIDv4', () {
    const Map<String, String> bad = <String, String>{
      'empty': '',
      'not a uuid': 'abc',
      'missing hyphens': '3f2504e04f8941d39a0c0305e82c3301',
      'too short': '3f2504e0-4f89-41d3-9a0c-0305e82c330',
      'too long': '3f2504e0-4f89-41d3-9a0c-0305e82c33010',
      'trailing space': '3f2504e0-4f89-41d3-9a0c-0305e82c3301 ',
      'leading space': ' 3f2504e0-4f89-41d3-9a0c-0305e82c3301',
      'inner space': '3f2504e0-4f89-41d3-9a0c-0305e82c 3301',
      'trailing newline': r'3f2504e0-4f89-41d3-9a0c-0305e82c3301\n',
      'version 1': '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
      'version 3': '3f2504e0-4f89-31d3-9a0c-0305e82c3301',
      'version 5': '3f2504e0-4f89-51d3-9a0c-0305e82c3301',
      'nil uuid': '00000000-0000-0000-0000-000000000000',
      'variant 0': '3f2504e0-4f89-41d3-0a0c-0305e82c3301',
      'variant 7': '3f2504e0-4f89-41d3-7a0c-0305e82c3301',
      'variant c': '3f2504e0-4f89-41d3-ca0c-0305e82c3301',
      'non-hex letter': '3f2504e0-4f89-41d3-9a0c-0305e82c330g',
      'braced': '{3f2504e0-4f89-41d3-9a0c-0305e82c3301}',
      'urn prefixed': 'urn:uuid:3f2504e0-4f89-41d3-9a0c-0305e82c3301',
      'suffixed': '3f2504e0-4f89-41d3-9a0c-0305e82c3301x',
    };
    for (final MapEntry<String, String> entry in bad.entries) {
      test(entry.key, () {
        expect(confirmedReceipt(202, _body(entry.value)), isNull,
            reason: entry.key);
      });
    }
  });

  group('confirmedReceipt returns null for a malformed or unexpected body', () {
    const List<String> bodies = <String>[
      '',
      '   ',
      'not json',
      '{',
      '{"receipt":"$_valid","status":"recorded"',
      '{"receipt":"$_valid","status":"recorded"} trailing',
      'null',
      'true',
      '202',
      '"recorded"',
      '[]',
      '["$_valid"]',
      '{}',
      '{"receipt":"$_valid"}',
      '{"status":"recorded"}',
      '{"receipt":"$_valid","status":"pending"}',
      '{"receipt":"$_valid","status":"Recorded"}',
      '{"receipt":"$_valid","status":"recorded "}',
      '{"receipt":"$_valid","status":true}',
      '{"receipt":"$_valid","status":1}',
      '{"receipt":"$_valid","status":null}',
      '{"receipt":123,"status":"recorded"}',
      '{"receipt":true,"status":"recorded"}',
      '{"receipt":null,"status":"recorded"}',
      '{"receipt":["$_valid"],"status":"recorded"}',
      '{"receipt":{"value":"$_valid"},"status":"recorded"}',
      '{"data":{"receipt":"$_valid","status":"recorded"}}',
    ];
    for (final String body in bodies) {
      test('body: $body', () {
        expect(confirmedReceipt(202, body), isNull, reason: body);
      });
    }
  });
}
