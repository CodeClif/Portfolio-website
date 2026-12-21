# The world at /world/

Built on [brunosimon/folio-2025](https://github.com/brunosimon/folio-2025), MIT licence, Copyright (c) 2025 Bruno Simon.
The licence is kept in `LICENSE-folio-2025.md` and served at `/world/LICENSE.txt`. Keep the credit.

`public/world/` is the built result. To rebuild: copy the upstream commit named in `UPSTREAM`,
run `python3 -I port.py <copy> overlay`, then `npm ci --ignore-scripts && npm run build` in the copy,
then `python3 -I stamp.py <copy>/dist overlay` and copy `dist/` to `public/world/`.

Left out: sound recordings, analytics, server features, and the author's career, lab and time machine areas.

`stamp.py` adds startup hints for the actual built module and physics files, puts the first scene ahead of decorative assets, and stamps the offline worker. Returning players can load the saved page even if the network stalls, while the worker refreshes it in the background.
