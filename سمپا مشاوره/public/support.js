(function () {
  var form = document.getElementById("support-form"),
    track = document.getElementById("support-track"),
    reply = document.getElementById("support-reply");
  if (!form || !track || !reply) return;
  var code = "";
  function send(path, body) {
    return fetch("/api/support" + path, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    })
      .catch(function () {
        throw Error("ارتباط برقرار نشد. نوشته‌ات پاک نشده، دوباره بفرست.");
      })
      .then(function (r) {
        return r
          .json()
          .catch(function () {
            return {};
          })
          .then(function (j) {
            if (!r.ok) throw Error(j.error || "ثبت نشد. دوباره تلاش کن.");
            return j;
          });
      });
  }
  function bind(el, work) {
    var out = el.querySelector("output"),
      button = el.querySelector("button");
    el.addEventListener("submit", function (e) {
      e.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      out.textContent = "در حال ارسال…";
      work(new FormData(el), out)
        .catch(function (x) {
          out.textContent = x.message;
        })
        .finally(function () {
          button.disabled = false;
        });
    });
  }
  var day = function (v) {
    return new Date(v).toLocaleString("fa-IR", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "Asia/Tehran",
    });
  };
  send("/options")
    .then(function (o) {
      var list = form.elements.category;
      list.replaceChildren.apply(
        list,
        o.categories.map(function (c) {
          return new Option(c, c);
        }),
      );
      if (o.hours)
        document.getElementById("support-time").textContent =
          "زمان هدف برای اولین پاسخ " +
          o.hours.toLocaleString("fa-IR") +
          " ساعت است.";
    })
    .catch(function () {});
  bind(form, function (data, out) {
    return send("", {
      category: data.get("category"),
      body: data.get("body"),
      contact: data.get("contact"),
    }).then(function (r) {
      form.reset();
      out.textContent = "ثبت شد. کد پیگیری‌ات را همین حالا نگه دار: ";
      var b = document.createElement("bdi");
      b.dir = "ltr";
      b.textContent = r.code;
      out.append(b);
      track.elements.code.value = r.code;
      out.scrollIntoView({ block: "center" });
    });
  });
  bind(track, function (data, out) {
    code = String(data.get("code"));
    return send("/track", { code: code }).then(function (t) {
      out.textContent = "";
      var add = function (text) {
        var p = document.createElement("p");
        p.textContent = text;
        out.append(p);
      };
      add(t.category + " • " + t.status + " • ثبت " + day(t.at));
      if (t.due && t.status !== "حل‌شده") add("موعد هدف پاسخ " + day(t.due));
      t.history.forEach(function (h) {
        if (h.text)
          add(day(h.at) + " • " + (h.from ? "تو" : "پشتیبانی") + ": " + h.text);
      });
      reply.hidden = false;
    });
  });
  bind(reply, function (data, out) {
    return send("/reply", { code: code, body: data.get("body") }).then(
      function (r) {
        reply.reset();
        out.textContent = "پیامت ثبت شد. وضعیت: " + r.status;
      },
    );
  });
})();
