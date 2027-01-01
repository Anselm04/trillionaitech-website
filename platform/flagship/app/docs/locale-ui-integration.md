# Website language selection

The Flutter source includes the language picker, stored preference and translated copy directly. English is the default. Spanish covers the hero, primary navigation, product and service details and enquiry controls. Some surrounding text and secondary pages remain in English.

The former patch utility now only checks for source markers. Use Flutter analysis, widget tests and the browser qualification workflow to validate behaviour, including persistence, route stability and switching back to English. Do not publish based on marker checks.
