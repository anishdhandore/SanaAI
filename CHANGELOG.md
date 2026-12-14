# Changelog

All notable changes to SanaAI are listed here.

## [1.0] — 2026-12-13

The first SanaAI release.

### Added
- **Résumé attach:** set the résumé file you send with applications on the Résumés page ("Sent with applications"), and autofill puts that exact file in the application's résumé upload box.
- **Skills:** Claude picks the skills from your résumé that fit the role, and autofill adds them to Workday's Skills box. Without Claude, it uses your résumé's skills as they are.
- **Work history and education:** autofill adds and fills Workday's work experience and education entries, including school search boxes, the degree list and field of study.
- **Address, ZIP code and education fields** on every supported application form.
- **Claude answers what's left:** questions your saved answers don't cover are answered by Claude and outlined in yellow for you to check.
- **Learning:** answers you type yourself are saved to your Q&A bank and used next time.
- **Ashby and Workday buttons:** Yes/No buttons and radio questions drawn as buttons are answered from your saved answers.
- **Tick agree boxes:** an optional switch to tick consent and acknowledgement boxes.
- **SanaAI's look:** a new default theme in indigo and marigold, a new symbol, and the SanaAI name across the app and extension.

### Changed
- **Multi-page applications:** the Fill form button resets on each new step of an application.
- **Faster Workday search boxes:** skills and field of study are searched straight away.
- **No telemetry:** SanaAI sends no usage data anywhere.

### Fixed
- When the extension has been reloaded, autofill says to refresh the page instead of reporting that Claude is unavailable.
