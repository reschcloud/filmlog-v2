# 0044 – Compact detail row in the capture form

- Status: accepted
- Date: 2026-12-14

## Context

ADR-0031 gave the capture form a single detail row whose summary always showed date/time plus
the set values ("Details · 14.12.2026 · 18:40 · 1/125 · f/5.6 · Nikkor · Teich"). Date and time
are filled in automatically and rarely changed in the field, yet they took the first part of the
only line the user sees while capturing. The same row could therefore not show, at a glance,
which of the optional values are actually set. The app could not tell the user at a glance that
the location failed: when GPS is unavailable, the row showed nothing about the location, although
the place is one of the few values that is still open in the field.

## Decision

- When the details are **collapsed**, the summary shows only the values that are set: exposure
  time, aperture, lens and the location. The word "Details" and date/time are hidden.
- Each value is a small chip. The location is the location pin (with the place name when one was
  found). If the GPS request failed, the pin is shown as a warning: red pin, red border and a
  tinted background, so that a missing position is visible without opening the details.
- The row stays one line: the chips do not wrap but scroll horizontally, and each chip is capped
  at 70 % width with an ellipsis. Its height therefore never changes when values appear or
  disappear (ADR-0029).
- **A tap on any value opens the details** – the whole row remains the native `<summary>` of the
  `<details>` element. When open, the chips are hidden and the word "Details" is shown as the
  heading of the fields.
- Without any set value the row shows "Details": the only affordance to open the form's details
  must not be a bare chevron.
- The edit/insert form in the roll detail follows the same summary (ADR-0031, "same structure"):
  it shows chips for the values it has (no GPS state, the place comes from the text field).

This supersedes ADR-0031 in the part "Eine Detailzeile" and the consequence "Datum und Uhrzeit
sind ohne Aufklappen sichtbar".

## Consequences

- Date and time are no longer visible while collapsed. They default to "now" and are changed
  deliberately, which now costs one tap more; the validation that opens the details when date or
  time is missing stays.
- The collapsed row answers "what is already set?" and flags a missing position immediately.
- Chips have to stay short; a very long lens name is cut off in the summary and readable in the
  open form.

## Alternatives considered

- **Keep date/time in the summary** – the most common case is an unchanged timestamp; the line
  would stay occupied by a value the user did not enter.
- **Always show the word "Details" before the chips** – redundant next to the values and costs
  horizontal space on a phone.
- **Let chips wrap to two lines** – the row would grow when a suggestion or the GPS result
  arrives, which is exactly the layout jump ADR-0029 and ADR-0031 avoid.
- **A separate warning line above the form** – a second, permanent line in the capture flow for a
  state that only matters when the location is missing.
