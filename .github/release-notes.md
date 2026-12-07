**FFBE Companion v{{VERSION}} · build {{BUILD}}**

A fan-made companion for Final Fantasy Brave Exvius: the Official archive and the Exvius Offline side, units, banners, items, events, My Box, the Team Builder and the Campaign page (import your Exvius Offline save).

> Fan project. It does not own the rights to any characters, names or art: FINAL FANTASY BRAVE EXVIUS © SQUARE ENIX CO., LTD. All rights reserved to SQUARE ENIX. Based on BF Companion's layout and design. Exvius Offline data and files are used from the FFBE Offline repo. See NOTICE.md.

### Which file do I need?

| You want to… | Download | How |
|---|---|---|
| **Use it in a browser** | nothing | Open {{PAGES}} |
| **Install it on Android** (works offline) | `ffbe-companion-{{NAME}}.apk` | Open the file on your phone and allow "Install unknown apps" for your browser or Files app when asked. Updates install over the top and keep your box. |
| **Host it yourself** | `ffbe-companion-web-{{NAME}}.zip` | Unzip and serve the folder with any web server (it must be served over http, not opened as a file). |
| **Run it in Docker** | nothing, or `ffbe-companion-docker-{{NAME}}.tar.gz` | `docker run -d -p 8820:80 {{IMAGE}}:{{VERSION}}`, or offline: `docker load -i ffbe-companion-docker-{{NAME}}.tar.gz` then `docker run -d -p 8820:80 ffbe-companion:{{VERSION}}`. Open http://localhost:8820 |

Docker tags: `{{IMAGE}}:{{VERSION}}`, `:build-{{BUILD}}`, `:latest`. Check downloads against `SHA256SUMS.txt`.
