// Prices on the reading pages come from the same source as checkout.
(function () {
  var cells = document.querySelectorAll("[data-price]");
  if (!cells.length) return;
  var note = document.getElementById("price-state");
  var show = function (n) {
    return Number(n).toLocaleString("fa-IR") + " تومان";
  };
  function load() {
    if (note) note.textContent = "در حال دریافت قیمت…";
    fetch("/api/offers")
      .then(function (r) {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(function (rows) {
        cells.forEach(function (cell) {
          var key = cell.dataset.price.split(".");
          var o = rows.find(function (x) {
            return x.tier === key[0];
          });
          cell.textContent = !o
            ? "فعلاً عرضه نمی‌شود"
            : key[1] === "first"
              ? show(o.firstMonth || o.amount)
              : key[1] === "days"
                ? Number(o.days).toLocaleString("fa-IR") + " روز"
                : show(o.amount);
        });
        if (note) note.textContent = "قیمت‌ها همین حالا از سامانهٔ سفارش دریافت شد.";
      })
      .catch(function () {
        if (!note) return;
        note.textContent = "دریافت قیمت ممکن نشد. ";
        var again = document.createElement("button");
        again.type = "button";
        again.textContent = "تلاش دوباره";
        again.onclick = load;
        note.append(again);
      });
  }
  load();
  addEventListener("online", load);
})();
