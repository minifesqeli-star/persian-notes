"""Loopback only. Generated users each have one private note and one session."""

import aiohttp, asyncio, time, collections, json, math, sys, random, secrets


async def prepare_users():
    users = []
    sem = asyncio.Semaphore(4)
    async with aiohttp.ClientSession("http://127.0.0.1:4142", trust_env=False) as c:

        async def register_user(i):
            async with sem:
                async with c.post(
                    "/api/auth/register",
                    allow_redirects=False,
                    json=dict(
                        name="Sample User",
                        email=secrets.token_hex(10) + "@example.org",
                        password=secrets.token_urlsafe(21) + "Aa1",
                        acceptTerms=True,
                    ),
                ) as r:
                    assert r.status == 201, (r.status, (await r.text())[:80])
                    d = await r.json()
                t = d["token"]
                async with c.post(
                    "/api/notes",
                    allow_redirects=False,
                    headers={"Authorization": "Bearer " + t},
                    json=dict(title="درس " + str(i), plainText="مرور درس فیزیک " * 100),
                ) as r:
                    assert r.status == 201, r.status
                    n = (await r.json())["note"]
                users.append([t, n["_id"], d["user"]["id"], n["title"]])

        await asyncio.gather(*(register_user(i) for i in range(1000)))
    return users


def summary(rows):
    times = sorted(r[1] for r in rows)
    return dict(
        n=len(times),
        status=dict(collections.Counter(r[2] for r in rows)),
        **{
            k: round(times[math.ceil(q * len(times)) - 1])
            for k, q in [("p50", 0.5), ("p95", 0.95), ("p99", 0.99), ("max", 1)]
        }
    )


async def phase(users, kind, delay, cycles=1):
    log = []
    start = time.perf_counter()
    peak = 0
    active = 0
    complete = 0
    async with aiohttp.ClientSession(
        "http://127.0.0.1:4142",
        trust_env=False,
        cookie_jar=aiohttp.DummyCookieJar(),
        connector=aiohttp.TCPConnector(limit=1000, keepalive_timeout=4),
        timeout=aiohttp.ClientTimeout(total=25),
    ) as c:

        async def journey(i, user):
            nonlocal peak, active, complete
            t, nid, uid, title = user
            auth = {"Authorization": "Bearer " + t}
            rng = random.Random(i)
            if delay:
                await asyncio.sleep(delay * i / len(users))
            steps = (
                ["list", "open", "search", "save", "verify"]
                if kind == "notes"
                else ["home", "guide", "article"]
            )
            doc = ""
            rev = 0
            for num, step in enumerate(steps * cycles):
                if num:
                    await asyncio.sleep(rng.uniform(1, 3))
                if step == "save":
                    doc = "مرور درس فیزیک " * 100 + " " + str(time.time_ns())
                path = {
                    "list": "/api/notes",
                    "search": "/api/search?q=درس",
                    "home": "/",
                    "guide": "/help",
                    "article": "/blog/tabdil-seda-be-jozve",
                }.get(step, "/api/notes/" + nid)
                data = (
                    {
                        "baseRevision": rev,
                        "plainText": doc,
                        "html": "<p>" + doc + "</p>",
                        "content": {
                            "type": "doc",
                            "content": [
                                {
                                    "type": "paragraph",
                                    "content": [{"type": "text", "text": doc}],
                                }
                            ],
                        },
                    }
                    if step == "save"
                    else None
                )
                active += 1
                peak = max(peak, active)
                tick = time.perf_counter()
                try:
                    async with c.request(
                        "PATCH" if data else "GET",
                        path,
                        headers=auth if kind == "notes" else {},
                        json=data,
                        allow_redirects=False,
                    ) as r:
                        body = await r.read()
                        status = str(r.status)
                        if r.status == 200:
                            if kind == "notes":
                                obj = json.loads(body)
                                notes = (
                                    obj["notes"]
                                    if step == "list"
                                    else (
                                        [v["note"] for v in obj["results"]]
                                        if step == "search"
                                        else [obj["note"]]
                                    )
                                )
                                if (
                                    len(notes) != 1
                                    or notes[0]["_id"] != nid
                                    or notes[0]["title"] != title
                                    or notes[0]["userId"] != uid
                                ):
                                    status = "unexpected_note"
                                elif step == "open":
                                    rev = notes[0].get("revision", 0)
                                elif (
                                    step in ["save", "verify"]
                                    and notes[0]["plainText"] != doc
                                ):
                                    status = "wrong_content"
                            elif (
                                'href="https://sampanote.ir' + path + '"'
                            ).encode() not in body:
                                status = "unexpected_page"
                except Exception as e:
                    status = type(e).__name__
                log.append([step, 1000 * (time.perf_counter() - tick), status])
                active -= 1
                if status != "200":
                    return
            complete += 1

        await asyncio.gather(*(journey(i, u) for i, u in enumerate(users)))
    elapsed = time.perf_counter() - start
    print(
        json.dumps(
            dict(
                kind=kind,
                users=len(users),
                ramp=delay,
                cycles=cycles,
                elapsed=round(elapsed, 2),
                peak=peak,
                complete=complete,
                rps=round(len(log) / elapsed, 1),
                all=summary(log),
                steps={
                    k: summary([r for r in log if r[0] == k])
                    for k in sorted(set(r[0] for r in log))
                },
            )
        ),
        flush=True,
    )


async def main():
    if sys.argv[1:] != ["--disposable-local-db"]:
        raise SystemExit(
            "Requires a fresh local-only test service with test registration on port 4142. Creates 1000 users and notes. Pass --disposable-local-db to confirm."
        )
    users = await prepare_users()
    await asyncio.sleep(4)
    assert len(users) == len(set(u[2] for u in users)) == 1000
    for n, kind, delay in [
        (1000, "public", 0),
        (100, "notes", 0),
        (500, "notes", 0),
        (1000, "notes", 0),
        (1000, "notes", 10),
    ]:
        await phase(users[:n], kind, delay)
        await asyncio.sleep(2)


    await phase(users, "notes", 10, cycles=3)


if __name__ == "__main__":
    asyncio.run(main())
