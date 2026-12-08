# Play Console › App content › Data safety: answers

Drafted 2026-11-21 from what the app does (README › What leaves your phone, and
backend/README.md). Google's definitions decide; re-check them when filling the form.
"Collected" means sent off the device to us or a provider acting for us. Data a person sends
to an AI provider with their own key goes to a party they chose, at their request.

## Overview

| Question | Answer |
|---|---|
| Does the app collect or share any of the required user data types? | Yes |
| Is all collected data encrypted in transit? | Yes (https only; the release build allows no plain http) |
| Do you provide a way for users to request that their data be deleted? | Yes: email, and uninstalling deletes everything on the phone |
| Independent security review | No |

## Data types

| Data type | Collected | Shared | Processed ephemerally | Required or optional | Purposes |
|---|---|---|---|---|---|
| Health and fitness › Health info (what you eat, sent for AI lookups) | Yes | No (service providers only) | Yes: the server forwards it and stores nothing | Optional (AI help) | App functionality |
| Audio › Voice or sound recordings (spoken entries, OpenAI speech) | Yes | No | Yes | Optional | App functionality |
| App info and performance › Other (call counts and costs per random id) | Yes | No | No | Optional (subscription only) | App functionality, fraud prevention and security |
| Device or other IDs (the app's random subscriber id) | Yes | No | No | Optional (subscription only) | App functionality, account management |
| Financial info › Purchase history (via Google Play and RevenueCat) | Yes | No | No | Optional (subscription only) | App functionality, account management |

Not collected: name, email, location, contacts, photos (labels are read on the phone),
files, calendar, messages, web history, crash logs (debug logs leave only when the person
shares them), app interactions, advertising id.

## Notes for the form

- **Service providers aren't "sharing".** OpenAI (as our processor for subscribers),
  RevenueCat and Google Play act on our behalf.
- **Open Food Facts gets a barcode number.** It identifies a product, not a person, and
  isn't a listed user data type.
- **The own-key path.** A person who pastes their own key sends their words straight from the phone
  to the provider they picked, under that provider's terms. That's user-initiated and
  disclosed in the app before the first send.
- **Health apps declaration (App content › Health apps).** Nutrition and diet tracking. Not
  a medical device, no medical claims.
