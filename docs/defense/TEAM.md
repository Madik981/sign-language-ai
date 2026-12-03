# Team and user permissions

| Team member | GitHub | Contribution recorded in the repository |
|---|---|---|
| Erman Bauyrzhan | [Bauyrzhan05](https://github.com/Bauyrzhan05) | [Added camera recognition for 128 signs](https://github.com/Madik981/sign-language-ai/commit/451a84f) and [added Russian text and audio](https://github.com/Madik981/sign-language-ai/commit/2724cd3). |
| Kenzhebaev Madi | [Madik981](https://github.com/Madik981) | [Added the editor role](https://github.com/Madik981/sign-language-ai/commit/e2d293b), [automated the browser test for message history](https://github.com/Madik981/sign-language-ai/commit/b10317d), and [expanded the camera lessons for the RSL manual alphabet](https://github.com/Madik981/sign-language-ai/commit/09559f3). |
| Shadi Nursultan | [NursultanShadi](https://github.com/NursultanShadi) | [Standardized the web interface icons and updated Qolym’s visual design](https://github.com/Madik981/sign-language-ai/commit/a25ab86). |

| Role | Permissions to demonstrate |
|---|---|
| learner | Takes lessons and manages their own history. The editor endpoint returns 403. |
| editor | Creates, views, updates, and deletes dictionary drafts. |
| reviewer | Reviews the sign and its meaning, then publishes an entry with a reference video or returns it with feedback. |
| admin | Assigns roles to other accounts and can delete them. The app blocks admins from changing their own role or deleting their own account. Admin sessions are for account management. |

Guests can use the translator and public dictionary. Lessons, history, and the editor API require a session. The server checks the session and the stored role on every request.
