"""Apply the mixed-intent routing fix to platform/flagship/server/consultant.ts.

Base: main 4b40eaa590c1ea031c69fce61273877ed7f3882b
  consultant.ts  sha256 b10fb2b2a823f85ae6a24f80b32a1de4fd5b2c3cdef02a3e7c7c4ac2f3a0fedd
Result:
  consultant.ts  sha256 78ab0c4ab273b64e48c2b078c1d153067a24743a21e82d844802a45135f52284

Run from the repository root:

    python3 platform/flagship/server/apply-consultant-mixed.py

The script refuses to write unless the input is the exact base file, every
anchor occurs exactly once, and the output matches the expected digest.
"""

import hashlib
import pathlib
import sys

BASE = "b10fb2b2a823f85ae6a24f80b32a1de4fd5b2c3cdef02a3e7c7c4ac2f3a0fedd"
RESULT = "78ab0c4ab273b64e48c2b078c1d153067a24743a21e82d844802a45135f52284"

PAIRS = [
    (
        r'''function bookingProject(text:string):string|undefined {
  const booking=text.search(/\b(book(?:ings?)?|schedul(?:e|ing)|appointments?|reservations?|reserv(?:as?|ar)|citas?|agendar|turnos?)\b/);''',
        r'''// A declined appointment ("no quiero una cita", "please don't schedule a
// meeting") is not a request to meet. It is removed before any index is taken,
// so a refusal plus a website or app for the visitor's own clients stays a
// build project rather than an appointment change.
const declinedAppointment=/\b(?:no quiero|no deseo|no necesito|mejor no|please dont|dont|do not|does not|not|never|without|sin|no)\b[^.,;]{0,30}\b(?:citas?|consultas?|reuniones?|reunion|llamadas?|appointments?|consultations?|meetings?|calls?|bookings?|reservas?)\b/g;
function bookingProject(raw:string):string|undefined {
  const text=raw.replace(declinedAppointment,' ');
  const booking=text.search(/\b(book(?:ings?)?|schedul(?:e|ing)|appointments?|reservations?|reserv\w*|citas?|agendar|turnos?)\b/);''',
    ),
    (
        r'''  const needsCheck=pastRequest || ((appointment || followUp) && (existing || statusQuestion || held)) ||
    (personal && !requesting) || (negative && (appointment || requesting));''',
        r'''  // A refusal of an appointment ("no quiero una cita") is not a booking to
  // check, so the negative clause reads the text with those refusals removed.
  const declinedText=text.replace(declinedAppointment,' ');
  const declinedAppointmentMention=/\b(appointments?|consultations?|bookings?|reservations?|calls?|meetings?|citas?|consultas?|reservas?|reuniones|reunion|llamadas?)\b/.test(declinedText) ||
    /\b(book|schedule|arrange|agendar|reservar|programar|concertar|solicitar)\b/.test(declinedText);
  const needsCheck=pastRequest || ((appointment || followUp) && (existing || statusQuestion || held)) ||
    (personal && !requesting) || (negative && declinedAppointmentMention);''',
    ),
    (
        r'''  const service=project ?? communication ?? feature ?? (Object.hasOwn(services,topic) ? topic : undefined);''',
        r'''  const declinedProject=declinedText!==text ? channel : undefined;
  const service=project ?? communication ?? feature ?? declinedProject ?? (Object.hasOwn(services,topic) ? topic : undefined);''',
    ),
]


def digest(text: str) -> str:
    return hashlib.sha256(text.encode("utf8")).hexdigest()


def main() -> int:
    path = pathlib.Path(__file__).with_name("consultant.ts")
    source = path.read_text(encoding="utf8")
    current = digest(source)
    if current == RESULT:
        print("consultant.ts already patched:", current)
        return 0
    if current != BASE:
        print(f"refusing: consultant.ts sha256 {current} is not the expected base {BASE}")
        return 1
    for anchor, replacement in PAIRS:
        count = source.count(anchor)
        if count != 1:
            print(f"refusing: anchor found {count} times, expected 1: {anchor.splitlines()[0][:70]!r}")
            return 1
        source = source.replace(anchor, replacement)
    result = digest(source)
    if result != RESULT:
        print(f"refusing: result sha256 {result} does not match the expected {RESULT}")
        return 1
    path.write_text(source, encoding="utf8")
    print("consultant.ts patched:", result)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
