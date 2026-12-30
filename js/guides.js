// Setup wording, kept as data so it can be corrected without touching the screens.
// step: {t: title, d: [lines], copy?: [exact words to paste], address?: show the private address here}
// iPhone steps follow docs/iphone-automation.md (iOS 27). They have not been run on a real phone.
export const GUIDES = {
  calendar: {
    gives: 'Your events on Today',
    steps: [
      { t: 'On the laptop, open calendar.google.com', d: ['Sign in with your own Google account.'], copy: ['https://calendar.google.com'] },
      { t: 'Click the gear, then Settings', d: ['The gear is at the top right.'] },
      { t: 'Click your calendar', d: ['On the left, under "Settings for my calendars".'] },
      { t: 'Click "Integrate calendar"', d: ['Find "Secret address in iCal format" and click the copy button beside it.', 'Treat it like a password.'] },
      { t: 'Paste it in the box below', d: ['Then press "Save and connect".'] },
    ],
    stuck: 'You copied the "Public address". Use the one called "Secret address in iCal format".',
  },
  canvas: {
    gives: 'Due dates for class work',
    steps: [
      { t: 'Sign in to Canvas and open Calendar', d: ['Calendar is in the left menu.'] },
      { t: 'Click "Calendar Feed"', d: ['Near the bottom right of the calendar.'] },
      { t: 'Copy the whole address', d: ['It starts with https and ends in .ics'] },
      { t: 'Paste it in the box below', d: ['Then press "Save and connect".'] },
    ],
    stuck: 'You copied the address of the Canvas page itself. It has to be the one inside "Calendar Feed".',
  },
  sleeper: {
    gives: 'Your fantasy matchup',
    steps: [
      { t: 'Open the Sleeper app', d: ['Tap your profile picture.'] },
      { t: 'Copy your username', d: ['It is the name shown with your picture, not your team name.'] },
      { t: 'Type it in the box below', d: ['Then press "Save and connect".'] },
    ],
    stuck: 'You typed the team or league name. Sleeper needs the username.',
  },
  health: {
    gives: 'Sleep, weight, steps, workouts',
    shortcut: 'HQ Sync',
    steps: [
      { t: 'Get the iPhone ready', d: ['Settings, General, Software Update: install iOS 27.', 'Settings, Apps, Shortcuts, Advanced: turn on "Allow Sharing Large Amounts of Data".'] },
      { t: 'Make your private address', d: ['Press the button, then Copy. You paste it in step 9.'], address: true },
      { t: 'Start the shortcut', d: ['Open the Shortcuts app and tap +. If it asks you to describe a shortcut, tap Editor.', 'Name it HQ Sync.', 'To add an action, type its name in the search box at the bottom.', 'To name a result, add "Set Variable" right after it.'], copy: ['HQ Sync'] },
      { t: 'Weight', d: ['Add "Find Health Samples". Type: Weight. Filter: Start Date is in the last 7 days. Sort by Start Date, Latest First. Limit: 1.', 'Add "Get Details of Health Sample": Value. Set Variable: weight.', 'Add "Get Details of Health Sample": Start Date (of the same samples).', 'Add "Format Date": Custom, type yyyy-MM-dd. Set Variable: weight_day.', 'The Health app must show pounds.'], copy: ['weight', 'weight_day', 'yyyy-MM-dd'] },
      { t: 'Daily totals, once for each of six', d: ['"Find Health Samples", filter Start Date is today, Group by Day. Then "Get Details of Health Sample": Value. Then Set Variable.', 'Steps: steps. Active Calories (or Active Energy): active. Dietary Energy: calories. Protein: protein. Carbohydrates: carbs. Total Fat: fat.'], copy: ['steps', 'active', 'calories', 'protein', 'carbs', 'fat'] },
      { t: 'Heart', d: ['Find "Resting Heart Rate", today, Latest First, Limit 1. Get Value. Set Variable: resting_hr.', 'Find "Heart Rate Variability", today. Add "Calculate Statistics": Average. Set Variable: hrv.'], copy: ['resting_hr', 'hrv'] },
      { t: 'Sleep', d: ['Find "Sleep", Start Date in the last 2 days, Oldest First, no limit, no grouping.', 'Add "Repeat with Each". Inside it: "Format Date" of Repeat Item Start Date (ISO 8601, include time), the same for End Date, then "Text": first date | second date | Repeat Item Value, with no spaces.', 'After End Repeat: "Combine Text" with New Lines. Set Variable: sleep.'], copy: ['sleep', '|'] },
      { t: 'Workouts (skip if your phone has no "Find Workouts")', d: ['"Find Workouts", Start Date in the last 2 days. "Repeat with Each".', 'Inside: "Format Date" of Start Date (ISO 8601 with time), "Get Time Between Dates" Start to End in Minutes, then "Text": type|start|minutes|miles|calories|', 'After End Repeat: "Combine Text" with New Lines. Set Variable: workouts.'], copy: ['workouts'] },
      { t: 'Send it', d: ['Add "Get Contents of URL" and paste your address in URL.', 'Tap Show More. Method: POST. Request Body: JSON.', 'For each name below: "Add new field", Text, type the name as the key, pick the matching variable as the value.', 'Then add "Show Result".'], address: true, copy: ['weight', 'weight_day', 'steps', 'active', 'resting_hr', 'hrv', 'calories', 'protein', 'carbs', 'fat', 'sleep', 'workouts'] },
      { t: 'Run it once with the phone unlocked', d: ['Tap the play button. Allow each Health question. When asked about sending data, tap "Always Allow".', 'A good reply says "Saved ... records" or "Already up to date". A record is one day or one workout of your health data.', 'Then delete "Show Result".'] },
      { t: 'Make it run by itself', d: ['Tap Edit, Automation, App. Choose two or three apps you open every day. Keep "Is Opened".', 'Turn Automation on and Notify off.', 'Tap the i button, Privacy, turn on "Allow Running When Locked".'] },
    ],
    stuck: 'A variable name is spelled differently from this list, or the phone was locked on the first run.',
  },
  card: {
    gives: 'Spending logged as you tap to pay',
    shortcut: 'HQ Card',
    steps: [
      { t: 'Make your private address', d: ['The same one as Apple Health. If that shortcut already works, copy the address out of its URL box.'], address: true },
      { t: 'New shortcut: HQ Card', d: ['In Shortcuts tap +, name it HQ Card.', 'Add the trigger "Wallet" (older iOS calls it "Transaction"). Choose your cards.', 'Automation on, Notify off (or "Run Immediately").'], copy: ['HQ Card'] },
      { t: 'Send the purchase', d: ['Add "Get Contents of URL": your address, Method POST, Request Body JSON.'], address: true },
      { t: 'Add four Text fields', d: ['For each value, tap the field, pick "Shortcut Input" (or "Transaction"), tap it again and choose Amount, Merchant, Card or Pass, Name, in that order.'], copy: ['tx_amount', 'tx_merchant', 'tx_card', 'tx_name'] },
      { t: 'Allow it when locked', d: ['Tap the i button, Privacy, "Allow Running When Locked".'] },
      { t: 'Buy something small with Apple Pay', d: ['Only a real tap proves it. The play button sends empty fields.', 'Plastic swipes and online purchases are not caught this way.'] },
    ],
    stuck: 'You pressed play to test. Only a real tap with the phone sends a purchase.',
  },
  photos: {
    gives: 'Favorite photos as daily memories',
    shortcut: 'HQ Photos',
    steps: [
      { t: 'Make your private address', d: ['The same one as Apple Health. If that shortcut already works, copy the address out of its URL box.'], address: true },
      { t: 'New shortcut: HQ Photos', d: ['Add "Find Photos". All must be true: Is Favorite, Is Not a Screenshot, Media Type is Image.', 'Sort by Random. Limit: 3.'], copy: ['HQ Photos'] },
      { t: 'Shrink and send each one', d: ['Add "Repeat with Each". Inside: "Resize Image" width 1600, then "Convert Image" to JPEG.', 'Then "Get Contents of URL": your address, Method POST, Request Body Form, "Add new field", File, key photo, value Converted Image.'], address: true, copy: ['1600', 'photo'] },
      { t: 'Run it every day', d: ['Trigger "Time of Day", daily, at a time you use your phone.', 'Automation on, Notify off, "Allow Running When Locked" on.'] },
      { t: 'Press play once', d: ['Tap "Always Allow" on each question. Heart a photo to let it be picked.'] },
    ],
    stuck: 'No photos are marked as Favorite, so there is nothing to send.',
  },
  reminders: {
    gives: 'A nudge at the right time',
    steps: [
      { t: 'On iPhone, add HQ to your home screen', d: ['In Safari tap Share, then "Add to Home Screen".'] },
      { t: 'Open HQ from the new icon', d: ['Sign in there once.'] },
      { t: 'Press "Turn on reminders"', d: ['Then tap Allow.'] },
      { t: 'Send a test', d: ['A notification should arrive within a minute.'] },
    ],
    stuck: 'You are in Safari, not the home screen icon. iPhone only allows notifications from the icon.',
  },
  banks: {
    gives: 'Balances and spending from your banks',
    stuck: 'The keys came from the test (Sandbox) side. Use the Production or live keys.',
  },
};

// Wording follows docs/bank-setup.md.
export const PROVIDERS = [
  { id: 'plaid', name: 'Plaid', title: 'Banks and cards', icon: 'bank', button: 'Connect a bank or card', fields: [['clientId', 'client_id'], ['secret', 'Production secret']],
    steps: ['Open dashboard.plaid.com/signup, make an account and confirm your email.', 'Open dashboard.plaid.com/trial-plan and apply for the Trial plan. Approval usually takes under a minute.', 'Open dashboard.plaid.com/developers/keys.', 'Copy the client_id and the Production secret, not the Sandbox one. Paste both below.'] },
  { id: 'snaptrade', name: 'SnapTrade', title: 'Brokerages', icon: 'chart-line', button: 'Connect a brokerage', fields: [['clientId', 'clientId'], ['consumerKey', 'consumerKey']],
    steps: ['Open dashboard.snaptrade.com/signup, choose Personal and confirm your email.', 'Turn on two-factor sign-in when it asks.', 'Open dashboard.snaptrade.com/api-key and create a Personal API key.', 'Copy the clientId and consumerKey. Paste both below.'] },
  { id: 'kalshi', name: 'Kalshi', title: 'Kalshi', icon: 'coins', fields: [['keyId', 'Key ID'], ['privateKey', 'Private key']],
    steps: ['Sign in at kalshi.com/account/profile.', 'Under API Keys, click "Create New API Key". Leave the type on Ed25519.', 'Give it only the read permission. If you can only make a full access key, stop.', 'Copy the Key ID and the whole private key, BEGIN to END lines included.'] },
];
