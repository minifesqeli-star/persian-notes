import concurrent.futures
import contextlib
import http.client
import json
import os
import secrets
import sqlite3
import tempfile
import threading
import unittest
from unittest.mock import patch
from datetime import datetime, timedelta, timezone
from pathlib import Path

from study_server import StudyHTTPServer, Store, Limiter, PRESENCE_TTL_SECONDS, sha


class Clock:
    def __init__(self):
        self.value = 1_798_000_000_000
        self.lock = threading.Lock()

    def __call__(self):
        with self.lock:
            return self.value

    def advance(self, seconds):
        with self.lock:
            self.value += int(seconds * 1000)


class ApiTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = str(Path(self.tmp.name) / "study.sqlite3")
        self.clock = Clock()
        self.start_server()

    def start_server(self):
        self.server = StudyHTTPServer(("127.0.0.1", 0), Store(self.db, self.clock))
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": .02}, daemon=True)
        self.thread.start()
        self.port = self.server.server_port

    def stop_server(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(3)

    def tearDown(self):
        self.stop_server()
        self.tmp.cleanup()

    def call(self, method, path, body=None, token=None, *, status=200, raw=None, headers=None):
        request_headers = dict(headers or {})
        if token:
            request_headers["Authorization"] = "Bearer " + token
        if raw is not None:
            payload = raw
            request_headers.setdefault("Content-Type", "application/json")
        elif body is not None:
            payload = json.dumps(body, ensure_ascii=False).encode()
            request_headers.setdefault("Content-Type", "application/json")
        else:
            payload = None
        with contextlib.closing(http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)) as conn:
            conn.request(method, path, body=payload, headers=request_headers)
            response = conn.getresponse()
            response_data = json.loads(response.read().decode())
            self.assertEqual(response.status, status, response_data)
            self.assertEqual(response.getheader("Cache-Control"), "no-store")
            self.assertEqual(response.getheader("X-Content-Type-Options"), "nosniff")
            return response_data

    def test_public_campaigns_are_reviewed_scoped_and_tokenless(self):
        import time
        now = int(time.time() * 1000)
        config = Path(self.tmp.name) / "campaigns.json"
        valid = {"id": "test", "placement": "home", "enabled": True,
                 "reviewed": True, "category": "education", "audience": "all_ages",
                 "title": "نمونه", "detail": "کتاب آموزشی", "url": "https://education.example.org/books",
                 "startsAt": now - 60_000, "expiresAt": now + 60_000}
        config.write_text(json.dumps({"allowedHosts": ["education.example.org"], "campaigns": [
            dict(valid, id="bad", url="https://unapproved.example.org"),
            dict(valid, id="unsafe", url="https://education.example.org/?tracker=1"),
            dict(valid, id="expired", expiresAt=now - 100),
            dict(valid, id="unreviewed", reviewed=False),
            dict(valid, id="restricted", audience="adults"),
            valid, dict(valid, id="other"), dict(valid, id="stats", placement="stats"), dict(valid, id="completion", placement="completion"), dict(valid, id="popup", placement="popup"),
        ]}), encoding="utf-8")
        with patch.dict(os.environ, {"STUDY_CAMPAIGNS_FILE": str(config)}):
            result = self.call("GET", "/v1/campaigns")
            self.assertEqual([x["id"] for x in result["campaigns"]], ["test", "stats", "completion", "popup"])
            self.assertTrue(all(x["sponsored"] for x in result["campaigns"]))
            self.assertNotIn("reviewed", result["campaigns"][0])
            self.call("POST", "/v1/campaigns", status=401)
            config.write_text("invalid", encoding="utf-8")
            self.assertEqual(self.call("GET", "/v1/campaigns"), {"campaigns": []})

    def account(self, alias="نیلوفر", model=0):
        value = self.call("POST", "/v1/accounts", {"alias": alias, "avatar": {"model": model, "hair": 2, "skin": 3, "outfit": 4, "accessory": 1}}, status=201)
        self.assertEqual(value["user"]["alias"], alias)
        self.assertEqual(value["user"]["milestone"], 0)
        self.assertNotEqual(value["token"], value["recoveryCode"])
        self.assertEqual(len(value["token"]), 43)
        return value

    def group(self, account, name="کتابخانهٔ ریتم"):
        return self.call("POST", "/v1/groups", {"name": name}, account["token"], status=201)["group"]

    def join(self, account, group, status=200):
        return self.call("POST", "/v1/groups/join", {"inviteCode": group["inviteCode"]}, account["token"], status=status)

    def detail(self, account, group):
        return self.call("GET", "/v1/groups/" + group["id"], token=account["token"])["group"]

    def get_member(self, observer, group, subject):
        return next(v for v in self.detail(observer, group)["members"] if v["id"] == subject["user"]["id"])

    def presence(self, account, group, state, seconds=0):
        return self.call("POST", "/v1/groups/" + group["id"] + "/presence", {"status": state, "sessionSeconds": seconds}, account["token"])

    def session(self, account, sid, seconds, *, start=None, end=None, subject="زیست‌شناسی", status=200):
        if start is None:
            start = self.clock()
            self.clock.advance(seconds)
        body = {"id": sid, "startedAt": start, "elapsedSeconds": seconds, "subject": subject}
        if end is not None:
            body["endedAt"] = end
        return self.call("POST", "/v1/sessions", body, account["token"], status=status)

    def test_account_avatar_and_private_access(self):
        a, b, outsider = self.account("سرو"), self.account("نیلوفر", 1), self.account("آفلاین", 2)
        group = self.group(a)
        self.assertEqual(group["members"][0]["seat"], 0)
        self.assertEqual(group["capacity"], 6)
        self.assertEqual(len(group["inviteCode"]), 12)
        self.call("GET", "/v1/groups/" + group["id"], token=outsider["token"], status=404)
        self.assertEqual(self.call("GET", "/v1/groups", token=outsider["token"]), {"groups": [], "pendingJoinRequests": []})
        self.call("GET", "/v1/me", token=secrets.token_urlsafe(32), status=401)
        self.assertEqual(self.call("GET", "/v1/me", token=a["token"])["user"], a["user"])
        self.join(b, group)
        member = self.get_member(b, group, a)
        self.assertEqual(member["avatar"], a["user"]["avatar"])
        self.assertEqual(member["status"], "offline")
        edited = {"model": 5, "hair": 3, "skin": 2, "outfit": 1, "accessory": 4, "eyeColor": 28}
        self.call("PATCH", "/v1/me", {"alias": "سروِ تازه", "avatar": edited}, a["token"])
        member = self.get_member(b, group, a)
        self.assertEqual(member["avatar"], edited)
        self.assertEqual(member["alias"], "سروِ تازه")
        self.assertNotIn("token", member)
        self.assertNotIn("recoveryCode", member)
        self.assertNotIn("subject", member)
        error = self.call("POST", "/v1/groups/" + group["id"] + "/presence", {"status": "studying", "sessionSeconds": 1}, outsider["token"], status=404)
        self.assertEqual(error["error"]["code"], "group_not_found")

    def test_all_milestones_persist_and_are_seen_by_other_member(self):
        a, b = self.account("اول"), self.account("دوم", 1)
        group = self.group(a)
        self.join(b, group)
        net = 0
        original = a["user"]["avatar"]
        for idx, (dur, expected) in enumerate([(3599, 0), (1, 1), (7199, 1), (1, 3), (14399, 3), (1, 7), (17999, 7), (1, 12)]):
            self.presence(a, group, "studying", min(dur, 9))
            response = self.session(a, f"s{idx}", dur)
            net += dur
            self.assertEqual(response, {"totalSeconds": net, "milestone": expected})
            self.presence(a, group, "studying", 0)
            own = self.call("GET", "/v1/me", token=a["token"])["user"]
            seen = self.get_member(b, group, a)
            for observed in (own, seen):
                self.assertEqual(observed["totalSeconds"], net)
                self.assertEqual(observed["milestone"], expected)
                self.assertEqual(observed["avatar"], original)
            self.assertEqual(seen["status"], "studying")
            self.assertEqual(seen["seat"], 0)
        self.stop_server()
        self.start_server()
        seen = self.get_member(b, group, a)
        self.assertEqual(seen["milestone"], 12)
        self.assertEqual(seen["totalSeconds"], 43200)
        self.assertEqual(seen["avatar"], original)
        self.clock.advance(PRESENCE_TTL_SECONDS + 1)
        seen = self.get_member(b, group, a)
        self.assertEqual((seen["status"], seen["sessionSeconds"], seen["milestone"]), ("offline", 0, 12))

    def test_presence_timeout_and_stable_seats(self):
        a, b, c = self.account("اول"), self.account("دوم"), self.account("سوم")
        group = self.group(a)
        self.join(b, group)
        self.join(c, group)
        self.presence(b, group, "studying", 33)
        self.assertEqual(self.get_member(a, group, b)["sessionSeconds"], 33)
        self.presence(b, group, "break", 33)
        self.assertEqual(self.get_member(a, group, b)["status"], "break")
        self.clock.advance(PRESENCE_TTL_SECONDS)
        self.assertEqual(self.get_member(a, group, b)["status"], "break")
        self.clock.advance(.001)
        self.assertEqual(self.get_member(a, group, b)["status"], "offline")
        self.assertEqual(self.get_member(a, group, b)["sessionSeconds"], 0)
        self.assertEqual(self.get_member(a, group, c)["seat"], 2)
        self.call("DELETE", "/v1/groups/" + group["id"] + "/members/me", token=b["token"])
        d = self.account("چهارم")
        self.join(d, group)
        self.assertEqual(self.get_member(a, group, c)["seat"], 2)
        self.assertEqual(self.get_member(a, group, d)["seat"], 1)
        # A second group can be joined but not simultaneously shown active.
        group2 = self.group(a, "اتاق دوم")
        self.join(c, group2)
        self.presence(c, group, "studying", 100)
        self.presence(c, group2, "studying", 105)
        self.assertEqual(self.get_member(a, group, c)["status"], "offline")
        self.assertEqual(self.get_member(a, group2, c)["status"], "studying")

    def test_capacity_join_idempotency_and_race(self):
        users = [self.account(f"member{i}", i % 6) for i in range(8)]
        group = self.group(users[0])
        def join_status(a):
            with contextlib.closing(http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)) as conn:
                conn.request("POST", "/v1/groups/join", json.dumps({"inviteCode": group["inviteCode"]}), {"Content-Type":"application/json", "Authorization":"Bearer " + a["token"]})
                r = conn.getresponse()
                return a, r.status, json.loads(r.read())
        with concurrent.futures.ThreadPoolExecutor(max_workers=7) as pool:
            results = list(pool.map(join_status, users[1:]))
        self.assertEqual(sorted(r[1] for r in results), [200]*5 + [409]*2)
        detail = self.detail(users[0], group)
        self.assertEqual(sorted(v["seat"] for v in detail["members"]), list(range(6)))
        for user, status, result in results:
            if status == 200:
                again = self.join(user, group)["group"]
                self.assertEqual(len(again["members"]), 6)
                self.assertEqual(sum(m["id"] == user["user"]["id"] for m in again["members"]), 1)
            else:
                self.assertEqual(result["error"]["code"], "group_full")
        self.assertEqual(self.call("POST", "/v1/groups/join", {"inviteCode": "ZZZZZZZZZZZZ"}, users[0]["token"], status=404)["error"]["code"], "invite_not_found")

    def test_overlapping_intervals_idempotent_retry_duplicates_and_time_validation(self):
        a = self.account()
        start = self.clock()
        self.clock.advance(3600)
        body = {"id":"first","startedAt": start, "endedAt":start+3600_000,"elapsedSeconds":1800,"subject":"شیمی"}
        def submit(_):
            return self.call("POST", "/v1/sessions", body, a["token"])
        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
            results = list(pool.map(submit, range(5)))
        self.assertTrue(all(v["totalSeconds"] == 1800 for v in results))
        error = self.call("POST", "/v1/sessions", {**body,"elapsedSeconds":1700}, a["token"], status=409)
        self.assertEqual(error["error"]["code"], "idempotency_conflict")
        error = self.session(a,"overlap", 600, start=start+2400_000, status=409)
        self.assertEqual(error["error"]["code"], "overlapping_session")
        # Intervals that touch but do not overlap are accepted.
        self.clock.advance(300)
        self.assertEqual(self.session(a,"adjacent",300,start=start+3600_000)["totalSeconds"],2100)
        self.assertEqual(self.session(a,"future",300,start=self.clock()+60*60*1000,status=400)["error"]["code"],"future_session")
        self.assertEqual(self.session(a,"old",10,start=start-3600_000,status=400)["error"]["code"],"pre_account_session")
        self.call("POST", "/v1/sessions", {**body,"id":"bad","elapsedSeconds":0}, a["token"], status=400)
        self.call("POST", "/v1/sessions", {**body,"id":"bad","elapsedSeconds":3601}, a["token"], status=400)
        self.assertEqual(self.call("GET", "/v1/me", token=a["token"])["user"]["totalSeconds"], 2100)

    def test_queued_offline_session_does_not_clear_newer_presence(self):
        a, b = self.account("اول"), self.account("دوم")
        group = self.group(a)
        self.join(b, group)
        old_start = self.clock()
        self.clock.advance(600)
        old_end = self.clock()
        self.clock.advance(300)
        self.presence(a, group, 'studying', 125)
        response = self.session(a, 'queued', 600, start=old_start, end=old_end)
        self.assertEqual(response['totalSeconds'], 600)
        seen = self.get_member(b, group, a)
        self.assertEqual((seen['status'],seen['sessionSeconds']), ('studying',125))

    def test_recovery_rotate_token_and_delete_cleanup(self):
        a, b = self.account("مالک"), self.account("عضو")
        group = self.group(a)
        self.join(b, group)
        self.presence(a, group, "studying", 60)
        self.session(a,"a1",3600)
        code = a["recoveryCode"]
        recovered = self.call("POST", "/v1/accounts/recover", {"recoveryCode":code})
        self.assertNotEqual(recovered["token"], a["token"])
        self.assertEqual(recovered["recoveryCode"], code)
        self.assertEqual(recovered["user"]["milestone"], 1)
        self.call("GET", "/v1/me", token=a["token"], status=401)
        # Network loss during recovery is safe: retry same recovery code.
        again = self.call("POST", "/v1/accounts/recover", {"recoveryCode":code})
        self.call("GET", "/v1/me", token=recovered["token"], status=401)
        self.assertEqual(again["user"]["id"], a["user"]["id"])
        newcode = self.call("POST", "/v1/me/recovery", token=again["token"])["recoveryCode"]
        self.assertNotEqual(newcode, code)
        self.call("POST", "/v1/accounts/recover", {"recoveryCode":code}, status=401)
        self.assertEqual(self.get_member(b, group, a)["status"], "offline")
        self.call("DELETE", "/v1/me", token=again["token"])
        self.call("GET", "/v1/me", token=again["token"], status=401)
        self.call("POST", "/v1/accounts/recover", {"recoveryCode":newcode}, status=401)
        detail = self.detail(b, group)
        self.assertEqual(detail["ownerId"], b["user"]["id"])
        self.assertEqual([x["id"] for x in detail["members"]], [b["user"]["id"]])
        self.call("POST", "/v1/groups/" + group["id"] + "/leave", token=b["token"])
        self.call("POST", "/v1/groups/" + group["id"] + "/leave", token=b["token"])
        self.call("GET", "/v1/groups/" + group["id"], token=b["token"], status=404)
        with sqlite3.connect(self.db) as c:
            self.assertEqual(c.execute("PRAGMA integrity_check").fetchone()[0], "ok")
            self.assertEqual(c.execute("PRAGMA foreign_key_check").fetchall(), [])
            self.assertEqual(c.execute("SELECT COUNT(*) FROM users").fetchone()[0],1)
            for table in ("sessions", "groups", "memberships"):
                self.assertEqual(c.execute("SELECT COUNT(*) FROM " + table).fetchone()[0],0)

    def test_validation_privacy_bounds(self):
        a = self.account("آزمون‌گر")
        self.call("POST", "/v1/accounts", {"alias":"\u202ehidden","avatar":{"model":0}}, status=400)
        self.call("POST", "/v1/accounts", {"alias":"valid","avatar":{"model":True}}, status=400)
        self.call("POST", "/v1/accounts", {"alias":"valid","avatar":{"model":6}}, status=400)
        self.call("POST", "/v1/accounts", {"alias":"valid","avatar":{"model":0,"skin":-1}}, status=400)
        self.call("POST", "/v1/accounts", {"alias":"valid","avatar":{"model":0},"phone":"123"}, status=400)
        self.call("PATCH", "/v1/me", {"alias":"x"*41}, a["token"], status=400)
        self.call("PATCH", "/v1/me", raw=b'{"alias":"one","alias":"two"}', token=a["token"], status=400)
        self.call("PATCH", "/v1/me", raw=b'{"alias":NaN}', token=a["token"], status=400)
        self.call("PATCH", "/v1/me", raw=b'{"alias":"'+b'x'*16384+b'"}', token=a["token"], status=413)
        self.call("PATCH", "/v1/me", raw=b'{"alias":"x"}', headers={"Content-Type":"text/plain"}, token=a["token"], status=415)
        self.call("GET", "/v1/groups?code=secret", token=a["token"], status=400)
        self.call("GET", "/healthz")
        self.session(a,"s1",1,subject="private subject not stored")
        with sqlite3.connect(self.db) as c:
            stored = c.execute("SELECT token_hash,recovery_hash FROM users").fetchone()
            self.assertEqual(stored, (sha(a["token"]), sha(a["recoveryCode"])))
            dump = '\n'.join(c.iterdump())
            for secret in (a["token"], a["recoveryCode"], "private subject not stored"):
                self.assertNotIn(secret, dump)
        if os.name == "posix":
            self.assertEqual(os.stat(self.db).st_mode & 0o777, 0o600)

    def test_private_weekly_competition_cap_calendar_window_prorating_and_rank(self):
        # Tehran midnight in January 2025 is 20:30 UTC on previous date;
        # test uses an independent fixed offset, not server boundary helper.
        tehran = timezone(timedelta(hours=3, minutes=30))
        def at(day, hour=0, minute=0):
            return int(datetime(2025, 1, day, hour, minute, tzinfo=tehran).timestamp()*1000)
        self.clock.value = at(1,8)
        a, b, outsider = self.account("اول"), self.account("دوم"), self.account("دیگر")
        group = self.group(a)
        self.join(b,group)
        self.clock.value = at(9,12)
        # Zero activity is unranked, and live presence alone never contributes.
        self.assertEqual(self.get_member(a,group,b)["weeklyRank"], 0)
        self.presence(b,group,"studying", 21600)
        self.assertEqual(self.get_member(a,group,b)["weeklyCappedSeconds"], 0)
        self.assertEqual(self.get_member(a,group,b)["studyDays"], 0)
        # Jan 2 falls outside Jan 3–9 inclusive. A long day is capped at 3h.
        self.session(a,"old",14400,start=at(2,8))
        self.session(a,"a-day3",13200,start=at(3,8))
        self.session(a,"a-day3-another",7200,start=at(3,15))
        # Cross midnight 23:30→01:30: 3600 net over 7200 wall seconds,
        # therefore 900 attributed Jan4 and 2700 attributed Jan5.
        self.session(a,"cross",3600,start=at(4,23,30),end=at(5,1,30))
        self.session(a,"a-nine-min",540,start=at(9,8))
        self.session(b,"b-day3",3600,start=at(3,10))
        self.session(b,"b-day8",600,start=at(8,10))
        self.session(b,"b-day9",600,start=at(9,10))
        av = self.get_member(b,group,a)
        bv = self.get_member(a,group,b)
        self.assertEqual((av["studyDays"],av["weeklyCappedSeconds"],av["weeklyRank"]),(3,14940,1))
        self.assertEqual((bv["studyDays"],bv["weeklyCappedSeconds"],bv["weeklyRank"]),(3,4800,2))
        # Four active days win against three, despite far fewer net seconds.
        self.session(b,"b-day7",600,start=at(7,10))
        av = self.get_member(b,group,a)
        bv = self.get_member(a,group,b)
        self.assertEqual((av["studyDays"],av["weeklyCappedSeconds"],av["weeklyRank"]),(3,14940,2))
        self.assertEqual((bv["studyDays"],bv["weeklyCappedSeconds"],bv["weeklyRank"]),(4,5400,1))
        self.assertEqual([x['seat'] for x in self.detail(a,group)['members']],[0,1])
        self.assertEqual(set(av),{"id","alias","avatar","totalSeconds","milestone","status","sessionSeconds","seat","weeklyCappedSeconds","studyDays","weeklyRank","role"})
        self.call("GET", "/v1/groups/"+group["id"], token=outsider["token"], status=404)
        # Rollover exactly at Tehran midnight, not UTC midnight. Day Jan3
        # disappears; seven-day elapsed totals are recomputed from durable DB.
        self.clock.value = at(10)
        av = self.get_member(b,group,a)
        bv = self.get_member(a,group,b)
        self.assertEqual((av["studyDays"],av["weeklyCappedSeconds"]),(2,4140))
        self.assertEqual((bv["studyDays"],bv["weeklyCappedSeconds"]),(3,1800))
        self.assertEqual((av["totalSeconds"],bv["totalSeconds"]),(38940,5400))

    def test_advanced_settings_permissions_invite_privacy_competition_and_capacity(self):
        owner, admin, member, outsider = [self.account(n) for n in ('مالک','مدیر','عضو','دیگر')]
        settings = {'name':'اتاق آرام','description':'خط نخست\nخط دوم','theme':'dusk','icon':7,'color':11,'capacity':4,
                    'joinPolicy':'invite','memberInvites':True,'competitionEnabled':True,'dailyGoalMinutes':195}
        group = self.call('POST','/v1/groups',settings,owner['token'],status=201)['group']
        path = '/v1/groups/'+group['id']
        self.assertEqual({k:group[k] for k in settings}, {**settings,'theme':1})
        self.assertEqual((group['requesterRole'],group['members'][0]['role']),('owner','owner'))
        self.assertTrue(group['canManage'] and group['canInvite'] and group['canTransfer'])
        self.join(admin,group)
        self.join(member,group)
        role_path=path+'/members/'+admin['user']['id']+'/role'
        self.call('POST',role_path,{'role':'admin'},member['token'],status=403)
        self.call('POST',role_path,{'role':'admin'},outsider['token'],status=404)
        self.call('PATCH',path,{'name':'no'},member['token'],status=403)
        self.call('POST',path+'/invite/rotate',token=member['token'],status=403)
        self.call('POST',path+'/transfer',{'userId':admin['user']['id']},member['token'],status=403)
        self.call('POST',role_path,{'role':'admin'},owner['token'])
        aview=self.detail(admin,group)
        self.assertEqual(aview['requesterRole'],'admin')
        self.assertTrue(aview['canManage'] and aview['canInvite'])
        self.assertFalse(aview['canTransfer'])
        self.call('POST',path+'/transfer',{'userId':member['user']['id']},admin['token'],status=403)
        self.call('POST',path+'/members/'+member['user']['id']+'/role',{'role':'admin'},admin['token'],status=403)
        self.call('PATCH',path,{'capacity':2},admin['token'],status=409)
        for bad in ({'capacity':21},{'capacity':1},{'theme':3},{'icon':32},{'color':-1},{'dailyGoalMinutes':14},{'dailyGoalMinutes':721},
                    {'memberInvites':1},{'competitionEnabled':'false'},{'joinPolicy':'public'},{'description':'x'*301},{'ownerId':'x'}):
            self.call('PATCH',path,bad,owner['token'],status=400)
        g2=self.call('PATCH',path,{'memberInvites':False,'competitionEnabled':False,'capacity':3,'theme':2},admin['token'])['group']
        self.assertNotEqual(g2['inviteCode'],group['inviteCode'])
        self.assertEqual(g2['capacity'],3)
        self.assertFalse(g2['competitionEnabled'])
        self.assertFalse(g2['memberInvites'])
        self.assertEqual(g2['theme'],2)
        member_view=self.detail(member,group)
        self.assertEqual(member_view['requesterRole'],'member')
        self.assertFalse(member_view['canInvite'] or member_view['canManage'] or member_view['canTransfer'])
        self.assertNotIn('inviteCode',member_view)
        self.assertNotIn('pendingRequests',member_view)
        for m in member_view['members']:
            self.assertNotIn('weeklyRank',m)
            self.assertNotIn('weeklyCappedSeconds',m)
            self.assertNotIn('studyDays',m)
        self.join(outsider,group,status=404)  # previous visible invite revoked
        self.join(outsider,g2,status=409)  # new member limit enforced
        self.assertEqual(len(member_view['members']),3)

    def test_join_approval_resolution_privacy_and_cooldown(self):
        owner, ordinary, requester, rejected, outsider = [self.account(n) for n in ('مالک','عضو','متقاضی','رد','دیگر')]
        group=self.group(owner)
        self.join(ordinary,group)
        path='/v1/groups/'+group['id']
        group=self.call('PATCH',path,{'joinPolicy':'approval','memberInvites':False,'capacity':3},owner['token'])['group']
        first=self.join(requester,group)
        self.assertTrue(first['pending'])
        self.assertNotIn('group',first)
        self.assertEqual(first['request']['groupId'],group['id'])
        self.assertEqual(first['request']['status'],'pending')
        self.assertEqual(first,self.join(requester,group))  # retry is idempotent
        self.join(rejected,group)
        self.call('GET',path,token=requester['token'],status=404)
        self.call('POST',path+'/presence',{'status':'studying','sessionSeconds':8},requester['token'],status=404)
        self.assertEqual(self.call('GET','/v1/groups',token=requester['token'])['pendingJoinRequests'],[first['request']])
        self.assertEqual(self.call('GET','/v1/groups',token=outsider['token'])['pendingJoinRequests'],[])
        self.assertNotIn('pendingRequests',self.detail(ordinary,group))
        self.assertEqual({r['userId'] for r in self.detail(owner,group)['pendingRequests']},{requester['user']['id'],rejected['user']['id']})
        reqpath=path+'/requests/'+requester['user']['id']+'/approve'
        self.call('POST',reqpath,token=ordinary['token'],status=403)
        self.call('POST',reqpath,token=outsider['token'],status=404)
        done=self.call('POST',reqpath,token=owner['token'])['group']
        self.assertEqual(len(done['members']),3)
        self.call('POST',reqpath,token=owner['token'])  # approval retry
        own=self.call('GET','/v1/groups',token=requester['token'])
        self.assertEqual(own['pendingJoinRequests'],[])
        self.assertEqual(own['groups'][0]['requesterRole'],'member')
        self.assertNotIn('inviteCode',own['groups'][0])
        self.call('POST',path+'/requests/'+rejected['user']['id']+'/approve',token=owner['token'],status=409)
        self.assertEqual(len(self.detail(owner,group)['pendingRequests']),1)
        rpath=path+'/requests/'+rejected['user']['id']+'/reject'
        self.call('POST',rpath,token=owner['token'])
        self.call('POST',rpath,token=owner['token'])
        own=self.call('GET','/v1/groups',token=rejected['token'])
        self.assertEqual(own['groups'],[])
        self.assertEqual(own['pendingJoinRequests'][0]['status'],'rejected')
        self.join(rejected,group,status=409)
        self.call('POST',path+'/requests/'+rejected['user']['id']+'/approve',token=owner['token'],status=409)
        self.call('DELETE',path+'/members/me',token=requester['token'])
        self.clock.advance(86400)
        self.assertTrue(self.join(rejected,group)['pending'])
        self.call('DELETE',path+'/request/cancel',token=rejected['token'])
        self.assertEqual(self.call('GET','/v1/groups',token=rejected['token'])['pendingJoinRequests'],[])
        self.join(rejected,group)
        self.clock.advance(14*86400+1)
        self.assertEqual(self.detail(owner,group)['pendingRequests'],[])
        self.assertEqual(self.call('GET','/v1/groups',token=rejected['token'])['pendingJoinRequests'],[])

    def test_roles_removal_transfer_and_owner_departure(self):
        o,a,b,m=[self.account(n) for n in ('owner','adminA','adminB','member')]
        group=self.group(o);path='/v1/groups/'+group['id']
        for person in (a,b,m): self.join(person,group)
        def role(person,source,new):
            return self.call('POST',path+'/members/'+person['user']['id']+'/role',{'role':new},source['token'])['group']
        role(a,o,'admin');role(b,o,'admin')
        self.call('POST',path+'/members/'+o['user']['id']+'/role',{'role':'member'},o['token'],status=403)
        self.call('DELETE',path+'/members/'+o['user']['id'],token=a['token'],status=403)
        self.call('DELETE',path+'/members/'+b['user']['id'],token=a['token'],status=403)
        self.call('DELETE',path+'/members/'+a['user']['id'],token=m['token'],status=403)
        removed=self.call('DELETE',path+'/members/'+m['user']['id'],token=a['token'])['group']
        self.assertNotEqual(removed['inviteCode'],group['inviteCode'])
        self.call('GET',path,token=m['token'],status=404)
        self.join(m,group,status=404)
        self.join(m,removed)
        patched=self.call('PATCH',path,{'memberInvites':False},o['token'])['group']
        demoted=role(b,o,'member')
        self.assertNotEqual(demoted['inviteCode'],patched['inviteCode'])
        self.assertNotIn('inviteCode',self.detail(b,group))
        self.assertEqual(self.get_member(m,group,b)['role'],'member')
        current=self.call('POST',path+'/transfer',{'userId':m['user']['id']},o['token'])['group']
        self.assertEqual(current['requesterRole'],'admin')
        self.assertEqual(current['ownerId'],m['user']['id'])
        self.assertEqual(self.detail(m,group)['requesterRole'],'owner')
        self.call('POST',path+'/transfer',{'userId':o['user']['id']},a['token'],status=403)
        self.call('POST',path+'/leave',token=m['token'])
        # Prefer an existing admin; tie by joined_at then fixed seat => old owner.
        self.assertEqual(self.detail(a,group)['ownerId'],o['user']['id'])
        self.assertEqual(self.detail(o,group)['requesterRole'],'owner')
        self.assertEqual(self.get_member(o,group,b)['seat'],2)
        self.assertEqual(self.get_member(o,group,a)['seat'],1)

    def test_concurrent_approval_capacity_and_role_permissions(self):
        owner, admin, x, y = [self.account(n) for n in ('owner','admin','x','y')]
        group=self.call('POST','/v1/groups',{'name':'race','capacity':3},owner['token'],status=201)['group']
        self.join(admin,group)
        path='/v1/groups/'+group['id']
        self.call('POST',path+'/members/'+admin['user']['id']+'/role',{'role':'admin'},owner['token'])
        group=self.call('PATCH',path,{'joinPolicy':'approval'},owner['token'])['group']
        self.join(x,group);self.join(y,group)
        def approval(pair):
            manager,target=pair
            with contextlib.closing(http.client.HTTPConnection('127.0.0.1',self.port,timeout=5)) as conn:
                conn.request('POST',path+'/requests/'+target['user']['id']+'/approve',headers={'Authorization':'Bearer '+manager['token']})
                r=conn.getresponse();return r.status,json.loads(r.read())
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            result=list(pool.map(approval,[(owner,x),(admin,y)]))
        self.assertEqual(sorted(r[0] for r in result),[200,409])
        view=self.detail(owner,group)
        self.assertEqual(len(view['members']),3)
        self.assertEqual(len(view['pendingRequests']),1)
        self.assertEqual(sorted(m['seat'] for m in view['members']),[0,1,2])

    def test_original_schema_migration_preserves_accounts_invite_seats_and_sessions(self):
        self.stop_server()
        for suffix in ('','-wal','-shm'):
            Path(self.db+suffix).unlink(missing_ok=True)
        token_o,token_m=secrets.token_urlsafe(32),secrets.token_urlsafe(32)
        uid_o,uid_m,gid=secrets.token_hex(12),secrets.token_hex(12),secrets.token_hex(12)
        invite='23456789ABCD'
        avatar=json.dumps({'model':2,'hair':3,'skin':1,'outfit':4,'accessory':1})
        now=self.clock()
        with sqlite3.connect(self.db) as c:
            c.executescript("""
                CREATE TABLE users(id TEXT PRIMARY KEY,token_hash TEXT NOT NULL UNIQUE,recovery_hash TEXT NOT NULL UNIQUE,alias TEXT NOT NULL,avatar_json TEXT NOT NULL,total_seconds INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL);
                CREATE TABLE groups(id TEXT PRIMARY KEY,name TEXT NOT NULL,invite_code TEXT NOT NULL UNIQUE,owner_id TEXT NOT NULL REFERENCES users(id) DEFERRABLE INITIALLY DEFERRED,created_at INTEGER NOT NULL);
                CREATE TABLE memberships(group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,seat INTEGER NOT NULL CHECK(seat>=0 AND seat<6),joined_at INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'offline',session_seconds INTEGER NOT NULL DEFAULT 0,presence_at INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(group_id,user_id),UNIQUE(group_id,seat));
                CREATE TABLE sessions(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,id TEXT NOT NULL,started_at INTEGER NOT NULL,ended_at INTEGER NOT NULL,elapsed_seconds INTEGER NOT NULL,request_hash TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(user_id,id));
                PRAGMA user_version=1;
            """)
            c.execute('INSERT INTO users VALUES (?,?,?,?,?,?,?)',(uid_o,sha(token_o),sha(secrets.token_urlsafe(32)),'legacy owner',avatar,3600,now-7200_000))
            c.execute('INSERT INTO users VALUES (?,?,?,?,?,?,?)',(uid_m,sha(token_m),sha(secrets.token_urlsafe(32)),'legacy member',avatar,0,now-7200_000))
            c.execute('INSERT INTO groups VALUES (?,?,?,?,?)',(gid,'Old group',invite,uid_o,now-7200_000))
            c.execute('INSERT INTO memberships (group_id,user_id,seat,joined_at) VALUES (?,?,?,?)',(gid,uid_o,0,now-7200_000))
            c.execute('INSERT INTO memberships (group_id,user_id,seat,joined_at) VALUES (?,?,?,?)',(gid,uid_m,4,now-7000_000))
            c.execute('INSERT INTO sessions VALUES (?,?,?,?,?,?,?)',(uid_o,'old-session',now-7200_000,now-3600_000,3600,'digest',now-3600_000))
        self.start_server()
        path='/v1/groups/'+gid
        g=self.call('GET',path,token=token_m)['group']
        self.assertEqual(g['inviteCode'],invite)
        self.assertEqual(g['requesterRole'],'member')
        self.assertEqual((g['members'][0]['role'],g['members'][0]['totalSeconds'],g['members'][0]['milestone']),('owner',3600,1))
        self.assertEqual(g['members'][1]['seat'],4)
        self.assertEqual(g['description'],'')
        self.assertEqual(g['capacity'],6)
        self.call('PATCH',path,{'capacity':2,'description':'migrated'},token_o,status=409)
        self.call('PATCH',path,{'capacity':5,'description':'migrated'},token_o)
        self.call('POST',path+'/members/'+uid_m+'/role',{'role':'admin'},token_o)
        self.stop_server();self.start_server()
        g=self.call('GET',path,token=token_m)['group']
        self.assertEqual((g['requesterRole'],g['description'],g['capacity']),('admin','migrated',5))
        self.assertEqual(g['members'][1]['seat'],4)
        self.assertEqual(g['inviteCode'],invite)
        with sqlite3.connect(self.db) as c:
            self.assertEqual(c.execute('PRAGMA user_version').fetchone()[0],3)
            self.assertEqual(c.execute('SELECT COUNT(*) FROM sessions').fetchone()[0],1)
            self.assertEqual(c.execute('PRAGMA integrity_check').fetchone()[0],'ok')
            self.assertEqual(c.execute('PRAGMA foreign_key_check').fetchall(),[])

    def test_room_style_lighting_and_every_capacity_integer(self):
        owner, friend, third = [self.account(n) for n in ('room owner','friend','third')]
        settings={'name':'اتاق شخصی','capacity':2,'theme':2,'lightingAuto':False,'roomStyle':1,'tableStyle':2,'chairStyle':1}
        group=self.call('POST','/v1/groups',settings,owner['token'],status=201)['group']
        path='/v1/groups/'+group['id']
        self.assertEqual({k:group[k] for k in settings},settings)
        self.join(friend,group)
        self.join(third,group,status=409)
        self.call('PATCH',path,{'roomStyle':2},friend['token'],status=403)
        for capacity in range(2,21):
            result=self.call('PATCH',path,{'capacity':capacity},owner['token'])['group']
            self.assertEqual(result['capacity'],capacity)
            self.assertEqual([m['seat'] for m in result['members']],[0,1])
        # Independent settings: changing one furniture dimension or the
        # automatic-light flag never changes the other style selections.
        changed=self.call('PATCH',path,{'roomStyle':0,'lightingAuto':True},owner['token'])['group']
        self.assertEqual((changed['roomStyle'],changed['tableStyle'],changed['chairStyle'],changed['theme'],changed['lightingAuto']),(0,2,1,2,True))
        for bad in ({'roomStyle':3},{'tableStyle':-1},{'chairStyle':True},{'lightingAuto':0},{'capacity':21},{'capacity':1},{'capacity':False}):
            self.call('PATCH',path,bad,owner['token'],status=400)
        seen=self.detail(friend,group)
        self.assertEqual((seen['roomStyle'],seen['tableStyle'],seen['chairStyle'],seen['lightingAuto']),(0,2,1,True))
        self.stop_server();self.start_server()
        seen=self.detail(friend,group)
        self.assertEqual((seen['roomStyle'],seen['tableStyle'],seen['chairStyle'],seen['lightingAuto'],seen['capacity']),(0,2,1,True,20))

    def test_twenty_seats_concurrent_join_high_seat_shrink_conflict_and_ranking(self):
        accounts=[self.account('member'+str(i),i%6) for i in range(22)]
        owner=accounts[0]
        group=self.call('POST','/v1/groups',{'name':'large room','capacity':20},owner['token'],status=201)['group']
        path='/v1/groups/'+group['id']
        def join_status(a):
            with contextlib.closing(http.client.HTTPConnection('127.0.0.1',self.port,timeout=5)) as conn:
                conn.request('POST','/v1/groups/join',json.dumps({'inviteCode':group['inviteCode']}),{'Content-Type':'application/json','Authorization':'Bearer '+a['token']})
                r=conn.getresponse();return a,r.status,json.loads(r.read())
        with concurrent.futures.ThreadPoolExecutor(max_workers=21) as pool:
            results=list(pool.map(join_status,accounts[1:]))
        self.assertEqual(sorted(v[1] for v in results),[200]*19+[409]*2)
        members=self.detail(owner,group)['members']
        self.assertEqual([m['seat'] for m in members],list(range(20)))
        byid={a['user']['id']:a for a in accounts}
        t=self.clock();self.clock.advance(60)
        for i,m in enumerate(members,1):
            self.session(byid[m['id']],f'rank{i}',i,start=t)
        self.assertEqual(sorted(m['weeklyRank'] for m in self.detail(owner,group)['members']),list(range(1,21)))
        # Remove every middle seat but preserve the owner and the member in 19.
        current=group
        for m in members[1:19]:
            current=self.call('DELETE',path+'/members/'+m['id'],token=owner['token'])['group']
        self.assertEqual([m['seat'] for m in current['members']],[0,19])
        conflict=self.call('PATCH',path,{'capacity':19},owner['token'],status=409)
        self.assertEqual(conflict['error']['code'],'capacity_conflict')
        self.assertIn('20',conflict['error']['message'])
        self.assertEqual(self.call('PATCH',path,{'capacity':20},owner['token'])['group']['capacity'],20)
        current=self.call('DELETE',path+'/members/'+members[19]['id'],token=owner['token'])['group']
        current=self.call('PATCH',path,{'capacity':2},owner['token'])['group']
        retry=next(a for a,status,_ in results if status==409)
        joined=self.join(retry,current)['group']
        self.assertEqual([m['seat'] for m in joined['members']],[0,1])
        self.join(next(a for a,status,_ in reversed(results) if status==409 and a['user']['id']!=retry['user']['id']),joined,status=409)

    def test_v2_capacity_migration_preserves_settings_roles_pending_sessions_and_lifts_legacy_hole(self):
        self.stop_server()
        for suffix in ('','-wal','-shm'):
            Path(self.db+suffix).unlink(missing_ok=True)
        tokens=[secrets.token_urlsafe(32) for _ in range(3)]
        uid_o,uid_a,uid_p,gid=[secrets.token_hex(12) for _ in range(4)]
        invite='23456789ABCD';now=self.clock()
        avatar=json.dumps({'model':4,'hair':2,'skin':1,'outfit':3,'accessory':5})
        with sqlite3.connect(self.db) as c:
            c.executescript("""
                CREATE TABLE users(id TEXT PRIMARY KEY,token_hash TEXT NOT NULL UNIQUE,recovery_hash TEXT NOT NULL UNIQUE,alias TEXT NOT NULL,avatar_json TEXT NOT NULL,total_seconds INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL);
                CREATE TABLE groups(id TEXT PRIMARY KEY,name TEXT NOT NULL,invite_code TEXT NOT NULL UNIQUE,owner_id TEXT NOT NULL REFERENCES users(id) DEFERRABLE INITIALLY DEFERRED,created_at INTEGER NOT NULL,description TEXT NOT NULL DEFAULT '',theme INTEGER NOT NULL DEFAULT 0 CHECK(theme BETWEEN 0 AND 2),icon INTEGER NOT NULL DEFAULT 0,color INTEGER NOT NULL DEFAULT 0,capacity INTEGER NOT NULL DEFAULT 6 CHECK(capacity BETWEEN 2 AND 6),join_policy TEXT NOT NULL DEFAULT 'invite',member_invites INTEGER NOT NULL DEFAULT 1,competition_enabled INTEGER NOT NULL DEFAULT 1,daily_goal_minutes INTEGER NOT NULL DEFAULT 180);
                CREATE TABLE memberships(group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,seat INTEGER NOT NULL CHECK(seat>=0 AND seat<6),joined_at INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'offline',session_seconds INTEGER NOT NULL DEFAULT 0,presence_at INTEGER NOT NULL DEFAULT 0,role TEXT NOT NULL DEFAULT 'member' CHECK(role IN('owner','admin','member')),PRIMARY KEY(group_id,user_id),UNIQUE(group_id,seat));
                CREATE TABLE join_requests(group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,requested_at INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending',resolved_at INTEGER,PRIMARY KEY(group_id,user_id));
                CREATE TABLE sessions(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,id TEXT NOT NULL,started_at INTEGER NOT NULL,ended_at INTEGER NOT NULL,elapsed_seconds INTEGER NOT NULL,request_hash TEXT NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(user_id,id));
                PRAGMA user_version=2;
            """)
            for i,uid in enumerate((uid_o,uid_a,uid_p)):
                c.execute('INSERT INTO users VALUES (?,?,?,?,?,?,?)',(uid,sha(tokens[i]),sha(secrets.token_urlsafe(32)),'legacy'+str(i),avatar,10800 if i==0 else 0,now-14400_000))
            # Old v2 allowed member-count shrink with a high stable seat (5).
            c.execute('INSERT INTO groups VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',(gid,'Legacy v2',invite,uid_o,now-7200_000,'old description',2,9,13,2,'approval',0,0,95))
            c.execute('INSERT INTO memberships VALUES (?,?,?,?,?,?,?,?)',(gid,uid_o,0,now-7200_000,'offline',0,0,'owner'))
            c.execute('INSERT INTO memberships VALUES (?,?,?,?,?,?,?,?)',(gid,uid_a,5,now-7000_000,'studying',30,now,'admin'))
            c.execute('INSERT INTO join_requests VALUES (?,?,?,?,?)',(gid,uid_p,now-1000,'pending',None))
            c.execute('INSERT INTO sessions VALUES (?,?,?,?,?,?,?)',(uid_o,'old-v2',now-14400_000,now-3600_000,10800,'digest',now-3600_000))
        self.start_server()
        path='/v1/groups/'+gid
        g=self.call('GET',path,token=tokens[1])['group']
        self.assertEqual((g['requesterRole'],g['description'],g['theme'],g['icon'],g['color'],g['capacity'],g['joinPolicy'],g['memberInvites'],g['competitionEnabled'],g['dailyGoalMinutes']),('admin','old description',2,9,13,6,'approval',False,False,95))
        self.assertEqual((g['roomStyle'],g['tableStyle'],g['chairStyle'],g['lightingAuto']),(0,0,0,True))
        self.assertEqual(g['inviteCode'],invite)
        self.assertEqual([(m['seat'],m['role'],m['totalSeconds']) for m in g['members']],[(0,'owner',10800),(5,'admin',0)])
        self.assertEqual(g['pendingRequests'][0]['userId'],uid_p)
        req=self.call('GET','/v1/groups',token=tokens[2])['pendingJoinRequests']
        self.assertEqual(req[0]['groupId'],gid)
        conflict=self.call('PATCH',path,{'capacity':5},tokens[0],status=409)
        self.assertEqual(conflict['error']['code'],'capacity_conflict')
        g=self.call('PATCH',path,{'capacity':20,'roomStyle':2,'tableStyle':1,'chairStyle':2,'lightingAuto':False},tokens[1])['group']
        g=self.call('POST',path+'/requests/'+uid_p+'/approve',token=tokens[1])['group']
        self.assertEqual([m['seat'] for m in g['members']],[0,1,5])
        g=self.call('PATCH',path,{'joinPolicy':'invite'},tokens[0])['group']
        for i in range(5):
            fresh=self.account('new'+str(i)); g=self.join(fresh,{'inviteCode':invite})['group']
        self.assertEqual([m['seat'] for m in g['members']],list(range(8)))
        self.stop_server();self.start_server()
        g=self.call('GET',path,token=tokens[1])['group']
        self.assertEqual((g['roomStyle'],g['tableStyle'],g['chairStyle'],g['lightingAuto'],g['capacity']),(2,1,2,False,20))
        self.assertEqual(g['members'][5]['id'],uid_a)
        self.assertEqual(g['members'][5]['seat'],5)
        self.assertEqual(g['inviteCode'],invite)
        with sqlite3.connect(self.db) as c:
            self.assertEqual(c.execute('PRAGMA user_version').fetchone()[0],3)
            self.assertEqual(c.execute('SELECT COUNT(*) FROM sessions').fetchone()[0],1)
            self.assertEqual(c.execute('PRAGMA integrity_check').fetchone()[0],'ok')
            self.assertEqual(c.execute('PRAGMA foreign_key_check').fetchall(),[])
            self.assertRaises(sqlite3.IntegrityError,c.execute,'UPDATE groups SET capacity=7 WHERE id=?',(gid,))

    def test_group_limit(self):
        a = self.account()
        groups = [self.group(a, f"Group {i}") for i in range(10)]
        error = self.call("POST", "/v1/groups", {"name":"extra"}, a["token"], status=409)
        self.assertEqual(error["error"]["code"], "group_limit")
        self.assertEqual(len(self.call("GET", "/v1/groups", token=a["token"])["groups"]), 10)
        self.call("DELETE", "/v1/groups/" + groups[0]["id"] + "/leave", token=a["token"])
        self.group(a, "new seat")

    def test_limiter_bound_and_public_account_throttling(self):
        limiter = Limiter(4)
        self.assertTrue(limiter.allow("test",1))
        self.assertFalse(limiter.allow("test",1))
        for i in range(20):
            self.assertTrue(limiter.allow(str(i),1))
        self.assertEqual(len(limiter.buckets), 4)
        for _ in range(30):
            self.call("POST", "/v1/accounts/recover", {"recoveryCode":"wrong"}, status=401)
        self.call("POST", "/v1/accounts/recover", {"recoveryCode":"wrong"}, status=429)


if __name__ == "__main__":
    unittest.main()
