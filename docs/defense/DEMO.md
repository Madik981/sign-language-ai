# Qolym · seven-minute defense script

The instructor approved a demonstration on the [local app](http://localhost:3000/translate). [Slides](Qolym-English.pptx) · [Team and contributions](TEAM.md) · [Test results](TEST_RESULTS.md)

## Before the demo

1. Start Docker and PostgreSQL on this computer with `npm run db:up`. In PowerShell, run `& .\.local\demo-access\start.ps1` from the project root. Leave the terminal open. This script connects the app to a separate demo database. The [README](../../README.md) explains how to set up a fresh clone and install the media bundle on another computer.
2. Check that the [API](http://127.0.0.1:4000/v1/health) and [ML service](http://127.0.0.1:8765/health) respond. Point the camera at yourself. Make sure the model has loaded and check the lighting and framing. Close other apps that are using the camera.
3. Open two separate browser profiles. In profile A, sign in as a learner and open the translator. In profile B, sign in as an editor and open `/dictionary/editor`. Tabs in the same profile share a session. The passwords are in `.local/demo-access/Qolym-access.pdf`. Close the PDF and the password manager before sharing your screen.
4. In profile A, select Russian as the interface language, Kazakh as the output language, and RSL as the sign language. Start with history turned off. If you repeat the demo, delete your test message and reset the history setting.

## 1 · 0:00–0:35 · A short message

**Say.** “Imagine one person wants to send a short message in Russian Sign Language. The other person reads it in Kazakh on the screen. We’ll show how to send that message. After Qolym reads the sign, the user can edit the message, choose to save it, and later delete it from history. Erman Bauyrzhan, Kenzhebaev Madi, and Shadi Nursultan built this project.”

**Do.** Get ready to switch from the first slide to the translator in profile A.

## 2 · 0:35–1:45 · From RSL to Kazakh text

**Say.** “The app is in Russian and the result will appear in Kazakh. First I let the browser use the camera. Then I give Qolym separate permission to send frames to the model. The model recognizes 95 words and phrases and 33 fingerspelled letters.”

**Do.** Turn on the camera and keep your shoulders and both hands in view. Show one RSL sign you have tried before and pause. Read the result that appears on the screen. If a video example is installed, open it for the recognized sign. Turn off the camera.

**Expected result.** The text for the sign appears in the message box. If Qolym has not recognized the sign after 15 seconds, tell the audience. To continue with the history demo, type “Сәлеметсіз бе” (“Hello” in Kazakh) and say that you entered the text by hand.

## 3 · 1:45–2:35 · Where are the frames processed?

**Say.** “The camera and the interface run in the browser. After the user gives consent, NestJS asks for a ticket that expires quickly. The browser uses the ticket to open a WebSocket connection. Next.js sends the frames to a local Python service, and the browser shows the model’s result. PostgreSQL stores sessions, roles, and saved data. The server processes the frames in memory. The demo can recognize signs when the local Python service is running.”

**Do.** Point out the HTTP request path and the WebSocket path for frames on the slide.

## 4 · 2:35–3:20 · How the database stores messages

**Say.** “The app keeps a history setting and a record of the user’s consent. The API saves the message to the account that owns the session. A message can have several edits. If the browser sends the same save request again with the same `client_id`, the app keeps one copy. Deleting a message also removes its edits. We’ll show these actions in the app next.”

**Do.** Show the relationship `users → translation_utterances → translation_corrections`. If someone asks for the full ER diagram, open the [database schema](../DATABASE_SCHEMA.md).

## 5 · 3:20–4:50 · Message history

**Say and show.** In profile A, click “История выключена” (History is off). Turn on history in Settings and return to the translator. Say “History is on. I choose which message to save.” Save the message and find it in “История” (History). Click “Изменить” (Edit), add “!” to the end, save it, and show the updated text. Delete the entry, confirm the deletion, and reload the page. Show that the history is empty.

**If asked about access.** “The server uses the cookie set at login to identify the session. Other users cannot read or edit a record even if they know its ID. We checked that in a separate API test.”

## 6 · 4:50–6:15 · Two roles and input validation

**Do.** Open the [editor API endpoint](http://localhost:3000/api/editor/drafts) in a new tab in profile A. The server returns 403 for the learner session. Switch to profile B with the editor open. Try leaving a required field blank on a new entry. Then fill in the name and description in both languages. For the names, use “Демо” (Demo) and “Сынақ” (Test in Kazakh). Save the entry and show it in the list of drafts. Delete only the entry you created during the demo.

**Say.** “The server checks the role on the account. Editors can save drafts. Before publishing an entry, a reviewer checks the reference video and the meaning in both languages. The API returns 401 for a guest. Admins manage other accounts’ roles.”

**Server validation.** In the translator tab in profile A, open Developer Tools and select Network. Send this request from the console. Show the 400 status and the field error in the response. The daily goal must be between 1 and 3.

```js
const response = await fetch('/api/preferences', {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json', 'X-Signa-Client': 'web' },
  body: JSON.stringify({ daily_goal: 9 })
})
console.log(response.status, await response.json())
```

## 7 · 6:15–7:00 · Test results and limits

**Say.** “We built the API and the web app. We applied twelve migrations to a temporary PostgreSQL database. All 55 checks in Node.js and the browser history scenario passed. Today we showed how to recognize a sign, edit the text, and delete a record [if the sign was missed, say what happened during the demo]. We still need to measure recognition accuracy with new users. KRSL support and translation of full sentences need further research.”

**Wrap up.** Make sure the camera is off and sign out of the demo accounts. These accounts use a separate database. After the defense, the owner of the demo environment deletes the accounts and the separate sign-in guide.
