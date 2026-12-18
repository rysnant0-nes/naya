(function () {
  "use strict";

  const dances = Array.isArray(window.tariData) ? window.tariData : [];
  const geo = window.petaIndonesia || null;
  const STORAGE_VISITED = "senitari-visited-v3";
  const CLUSTER_DISTANCE = 22;

  const ICONS = {
    tangan: '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10.5V4.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v7"/><path d="M8 12.5 6.6 10a1.6 1.6 0 0 0-2.8 1.5L6.4 17A6 6 0 0 0 12 20.5h1.4a6 6 0 0 0 6-6V13"/>',
    piring: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/>',
    selendang: '<path d="M3 8c3-3 5 3 8 0s5 3 8 0"/><path d="M3 13c3-3 5 3 8 0s5 3 8 0"/><path d="M3 18c3-3 5 3 8 0s5 3 8 0"/>',
    topeng: '<path d="M4 6h16v6a8 8 0 0 1-16 0V6Z"/><circle cx="9" cy="11" r="1.4"/><circle cx="15" cy="11" r="1.4"/><path d="M9 16c2 1.5 4 1.5 6 0"/>',
    mata: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    bunga: '<circle cx="12" cy="7" r="3"/><circle cx="16.5" cy="10.5" r="3"/><circle cx="14.8" cy="15.8" r="3"/><circle cx="9.2" cy="15.8" r="3"/><circle cx="7.5" cy="10.5" r="3"/><circle cx="12" cy="12" r="2"/>',
    kipas: '<path d="M12 21V11"/><path d="M12 11 4 8a8 8 0 0 1 16 0l-8 3Z"/><path d="M12 11 7.5 5.5"/><path d="M12 11V4"/><path d="M12 11l4.5-5.5"/>',
    perisai: '<path d="M12 3 5 6v6c0 4.2 2.9 7.6 7 9 4.1-1.4 7-4.8 7-9V6l-7-3Z"/><path d="M9 12l2 2 4-4"/>',
    lingkaran: '<circle cx="12" cy="5" r="2"/><circle cx="19" cy="12" r="2"/><circle cx="12" cy="19" r="2"/><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="3"/>'
  };

  const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';
  const CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  const el = {
    mapFull: document.querySelector(".map-full"),
    mapStage: document.getElementById("mapStage"),
    mapCanvas: document.getElementById("mapCanvas"),
    mapMarkers: document.getElementById("mapMarkers"),
    infoPanel: document.getElementById("infoPanel"),
    detailOverlay: document.getElementById("detailOverlay"),
    detailModal: document.getElementById("detailModal"),
    detailContent: document.getElementById("detailContent"),
    detailClose: document.getElementById("detailClose")
  };

  const state = {
    activeId: null,
    lastFocused: null,
    visited: new Set(readVisited())
  };

  const TABS = [
    { key: "kenalan", label: "Kenalan" },
    { key: "gerakan", label: "Gerakan" },
    { key: "kostum", label: "Kostum & Properti" },
    { key: "fakta", label: "Musik & Fakta" }
  ];

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[character];
    });
  }

  function iconMarkup(key) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[key] || ICONS.lingkaran) + "</svg>";
  }

  function hasPhoto(dance) {
    return Boolean(dance.foto && dance.foto.src);
  }

  function visualMarkup(dance, eager) {
    if (!hasPhoto(dance)) {
      return iconMarkup(dance.ikon);
    }
    return '<img src="' + escapeHtml(dance.foto.src) + '" alt=""' +
      (eager ? "" : ' loading="lazy"') + ' decoding="async">';
  }

  function photoFigureMarkup(dance) {
    if (!hasPhoto(dance)) {
      return "";
    }
    const foto = dance.foto;
    const credit = '<span>Foto: <a href="' + escapeHtml(foto.sumber) + '" target="_blank" rel="noopener noreferrer">' +
      escapeHtml(foto.kredit) + "</a></span>";
    const license = foto.lisensi
      ? "<span>" + (foto.lisensiUrl
        ? '<a href="' + escapeHtml(foto.lisensiUrl) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(foto.lisensi) + "</a>"
        : escapeHtml(foto.lisensi)) + "</span>"
      : "";
    return '<figure class="detail-photo">' +
      '<img src="' + escapeHtml(foto.src) + '" alt="' + escapeHtml(foto.alt || ("Penari " + dance.nama)) + '" decoding="async">' +
      "<figcaption>" + credit + license + "</figcaption>" +
    "</figure>";
  }

  function byId(id) {
    return dances.find(function (dance) { return dance.id === id; }) || null;
  }

  function readVisited() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_VISITED) || "[]");
      return Array.isArray(raw) ? raw.filter(function (id) { return byId(id); }) : [];
    } catch (error) {
      return [];
    }
  }

  function persistVisited() {
    try {
      localStorage.setItem(STORAGE_VISITED, JSON.stringify(Array.from(state.visited)));
    } catch (error) {
      /* storage unavailable */
    }
  }

  function projectPercent(lat, lon) {
    const bounds = geo.bounds;
    return {
      x: ((lon - bounds.lonMin) / (bounds.lonMax - bounds.lonMin)) * 100,
      y: ((bounds.latMax - lat) / (bounds.latMax - bounds.latMin)) * 100
    };
  }

  function renderMap() {
    if (!geo) {
      return;
    }
    const ratio = geo.width / geo.height;
    document.documentElement.style.setProperty("--map-ratio", ratio.toFixed(4));

    const land = geo.paths.map(function (d) {
      return '<path d="' + d + '"></path>';
    }).join("");

    const labels = geo.labels.map(function (label) {
      return '<text class="map-label' + (label.size <= 12 ? " is-small" : "") + '" x="' + label.x + '" y="' + label.y + '" text-anchor="middle">' + escapeHtml(label.text) + "</text>";
    }).join("");

    el.mapCanvas.innerHTML =
      '<svg viewBox="0 0 ' + geo.width + " " + geo.height + '" role="img" aria-label="Peta Indonesia dengan titik tari daerah">' +
        '<g class="map-land">' + land + "</g>" +
        "<g>" + labels + "</g>" +
      "</svg>";
  }

  function layoutMarkers() {
    if (!el.mapStage || !el.mapMarkers) {
      return;
    }
    const width = el.mapStage.clientWidth;
    const height = el.mapStage.clientHeight;
    if (!width || !height) {
      return;
    }

    const points = dances.map(function (dance) {
      const percent = projectPercent(dance.koord.lat, dance.koord.lon);
      return {
        dance: dance,
        x: percent.x,
        y: percent.y,
        px: (percent.x / 100) * width,
        py: (percent.y / 100) * height
      };
    });

    const parent = points.map(function (_, index) { return index; });

    function root(index) {
      let current = index;
      while (parent[current] !== current) {
        parent[current] = parent[parent[current]];
        current = parent[current];
      }
      return current;
    }

    function join(a, b) {
      const rootA = root(a);
      const rootB = root(b);
      if (rootA !== rootB) {
        parent[rootB] = rootA;
      }
    }

    points.forEach(function (point, index) {
      for (let next = index + 1; next < points.length; next += 1) {
        const candidate = points[next];
        if (Math.hypot(candidate.px - point.px, candidate.py - point.py) < CLUSTER_DISTANCE) {
          join(index, next);
        }
      }
    });

    const grouped = new Map();
    points.forEach(function (point, index) {
      const key = root(index);
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key).push(point);
    });
    const groups = Array.from(grouped.values());

    function clampToStage(x, y, size) {
      const padX = ((size / 2 + 2) / width) * 100;
      const padY = ((size / 2 + 2) / height) * 100;
      return {
        x: Math.min(100 - padX, Math.max(padX, x)),
        y: Math.min(100 - padY, Math.max(padY, y))
      };
    }

    el.mapMarkers.innerHTML = groups.map(function (group) {
      if (group.length === 1) {
        const item = group[0];
        const dance = item.dance;
        const index = dances.indexOf(dance) + 1;
        const position = clampToStage(item.x, item.y, 24);
        const classes = ["map-marker"];
        if (state.visited.has(dance.id)) {
          classes.push("is-visited");
        }
        if (state.activeId === dance.id) {
          classes.push("is-active");
        }
        return (
          '<button class="' + classes.join(" ") + '" type="button" data-id="' + dance.id + '"' +
          ' style="left:' + position.x.toFixed(3) + "%;top:" + position.y.toFixed(3) + '%"' +
          ' aria-label="' + escapeHtml(dance.nama + ", " + dance.daerah) + '">' +
          '<span aria-hidden="true">' + index + "</span>" +
          '<span class="marker-label">' + escapeHtml(dance.nama) + "</span>" +
          "</button>"
        );
      }

      const ids = group.map(function (item) { return item.dance.id; });
      const names = group.map(function (item) { return item.dance.nama; });
      const x = group.reduce(function (sum, item) { return sum + item.x; }, 0) / group.length;
      const y = group.reduce(function (sum, item) { return sum + item.y; }, 0) / group.length;
      const position = clampToStage(x, y, 36);
      const isActive = state.activeId && ids.indexOf(state.activeId) !== -1;
      return (
        '<button class="map-cluster' + (isActive ? " is-active" : "") + '" type="button"' +
        ' data-cluster="' + ids.join(",") + '"' +
        ' style="left:' + position.x.toFixed(3) + "%;top:" + position.y.toFixed(3) + '%"' +
        ' aria-label="' + escapeHtml(group.length + " tari berdekatan: " + names.join(", ")) + '">' +
        group.length +
        "</button>"
      );
    }).join("");
  }

  function panelCloseMarkup() {
    return '<button class="panel-close" type="button" data-action="close-panel" aria-label="Tutup informasi tari">' + CLOSE + "</button>";
  }

  function showDancePanel(dance) {
    state.activeId = dance.id;
    el.infoPanel.innerHTML =
      panelCloseMarkup() +
      '<div class="panel-body">' +
        '<div class="panel-text">' +
          '<div class="panel-head">' +
            '<div class="dance-icon' + (hasPhoto(dance) ? " has-photo" : "") + '">' + visualMarkup(dance, false) + "</div>" +
            "<div>" +
              '<div class="panel-region">' + escapeHtml(dance.pulau) + " / " + escapeHtml(dance.daerah) + "</div>" +
              '<h2 class="panel-name">' + escapeHtml(dance.nama) + "</h2>" +
              '<p class="panel-tagline">' + escapeHtml(dance.tagline) + "</p>" +
            "</div>" +
          "</div>" +
          '<p class="panel-desc">' + escapeHtml(dance.deskripsi) + "</p>" +
        "</div>" +
        '<div class="panel-actions">' +
          '<button class="button button-primary" type="button" data-action="detail" data-id="' + dance.id + '">Baca detail ' + ARROW + "</button>" +
          '<button class="button button-ghost" type="button" data-action="close-panel">Tutup</button>' +
        "</div>" +
      "</div>";
    el.infoPanel.hidden = false;
    document.body.classList.add("has-panel");
    refreshMarkerStates();
  }

  function showClusterPanel(ids) {
    const group = ids.map(byId).filter(Boolean);
    if (!group.length) {
      return;
    }
    state.activeId = null;
    const islands = [];
    group.forEach(function (dance) {
      if (islands.indexOf(dance.pulau) === -1) {
        islands.push(dance.pulau);
      }
    });

    el.infoPanel.innerHTML =
      panelCloseMarkup() +
      '<h2 class="cluster-heading">' + group.length + " tari berdekatan</h2>" +
      '<p class="cluster-sub">' + escapeHtml(islands.join(" / ")) + " / pilih satu tari</p>" +
      '<div class="cluster-list">' +
        group.map(function (dance) {
          return (
            '<button class="cluster-item" type="button" data-action="pick" data-id="' + dance.id + '">' +
              "<strong>" + escapeHtml(dance.nama) + "</strong>" +
              "<span>" + escapeHtml(dance.daerah) + "</span>" +
            "</button>"
          );
        }).join("") +
      "</div>";
    el.infoPanel.hidden = false;
    document.body.classList.add("has-panel");
    refreshMarkerStates();
  }

  function refreshMarkerStates() {
    Array.from(el.mapMarkers.querySelectorAll(".map-marker")).forEach(function (marker) {
      marker.classList.toggle("is-active", marker.dataset.id === state.activeId);
    });
    Array.from(el.mapMarkers.querySelectorAll(".map-cluster")).forEach(function (cluster) {
      const ids = (cluster.dataset.cluster || "").split(",");
      cluster.classList.toggle("is-active", Boolean(state.activeId) && ids.indexOf(state.activeId) !== -1);
    });
  }

  function closePanel() {
    if (el.infoPanel.hidden) {
      return;
    }
    el.infoPanel.hidden = true;
    el.infoPanel.innerHTML = "";
    state.activeId = null;
    document.body.classList.remove("has-panel");
    refreshMarkerStates();
  }

  function markVisited(id) {
    if (state.visited.has(id)) {
      return;
    }
    state.visited.add(id);
    persistVisited();
    const marker = el.mapMarkers.querySelector('.map-marker[data-id="' + id + '"]');
    if (marker) {
      marker.classList.add("is-visited");
    }
  }

  function listMarkup(items) {
    return '<ul class="detail-list">' + items.map(function (item) {
      return "<li>" + escapeHtml(item) + "</li>";
    }).join("") + "</ul>";
  }

  function openDetail(id) {
    const dance = byId(id);
    if (!dance) {
      return;
    }

    state.lastFocused = document.activeElement;
    markVisited(id);

    const tabs = TABS.map(function (tab, index) {
      return (
        '<button class="detail-tab' + (index === 0 ? " is-active" : "") + '" type="button" role="tab"' +
        ' id="tab-' + tab.key + '" data-tab="' + tab.key + '" aria-selected="' + (index === 0 ? "true" : "false") + '">' +
        tab.label + "</button>"
      );
    }).join("");

    el.detailContent.innerHTML =
      '<div class="detail-header">' +
        '<div class="detail-header-inner">' +
          '<div class="dance-icon' + (hasPhoto(dance) ? " has-photo" : "") + '">' + visualMarkup(dance, true) + "</div>" +
          "<div>" +
            '<div class="detail-region">' + escapeHtml(dance.pulau) + " / " + escapeHtml(dance.daerah) + "</div>" +
            '<h2 id="detailTitle">' + escapeHtml(dance.nama) + "</h2>" +
            '<p class="detail-tagline">' + escapeHtml(dance.tagline) + "</p>" +
          "</div>" +
        "</div>" +
      "</div>" +
      '<div class="detail-tabs" role="tablist" aria-label="Bagian informasi tari">' + tabs + "</div>" +
      '<div class="detail-body">' +
        '<section class="detail-panel" id="panel-kenalan" role="tabpanel" aria-labelledby="tab-kenalan">' +
          photoFigureMarkup(dance) +
          "<h4>Tentang tarian</h4><p>" + escapeHtml(dance.deskripsi) + "</p>" +
          "<h4>Asal-usul</h4><p>" + escapeHtml(dance.asal) + "</p>" +
          "<h4>Makna</h4><p>" + escapeHtml(dance.makna) + "</p>" +
        "</section>" +
        '<section class="detail-panel" id="panel-gerakan" role="tabpanel" aria-labelledby="tab-gerakan" hidden>' +
          "<h4>Gerakan khas</h4>" + listMarkup(dance.gerakan) +
        "</section>" +
        '<section class="detail-panel" id="panel-kostum" role="tabpanel" aria-labelledby="tab-kostum" hidden>' +
          "<h4>Kostum penari</h4>" + listMarkup(dance.kostum) +
          "<h4>Properti</h4>" + listMarkup(dance.properti) +
        "</section>" +
        '<section class="detail-panel" id="panel-fakta" role="tabpanel" aria-labelledby="tab-fakta" hidden>' +
          "<h4>Musik pengiring</h4><p>" + escapeHtml(dance.musik) + "</p>" +
          '<div class="detail-fact"><strong>Fakta unik</strong><p>' + escapeHtml(dance.fakta) + "</p></div>" +
        "</section>" +
      "</div>" +
      '<div class="detail-actions">' +
        '<button class="button button-primary" type="button" data-action="close">Tutup detail</button>' +
        '<button class="button button-ghost" type="button" data-action="close">Kembali ke peta</button>' +
      "</div>";

    el.detailOverlay.hidden = false;
    el.detailModal.scrollTop = 0;
    el.detailClose.focus();
  }

  function closeDetail() {
    if (el.detailOverlay.hidden) {
      return;
    }
    el.detailOverlay.hidden = true;
    if (state.lastFocused && typeof state.lastFocused.focus === "function") {
      state.lastFocused.focus();
    }
  }

  function activateTab(key) {
    Array.from(el.detailContent.querySelectorAll(".detail-tab")).forEach(function (tab) {
      const isActive = tab.dataset.tab === key;
      tab.classList.toggle("is-active", isActive);
      tab.setAttribute("aria-selected", isActive ? "true" : "false");
    });
    Array.from(el.detailContent.querySelectorAll(".detail-panel")).forEach(function (panel) {
      panel.hidden = panel.id !== "panel-" + key;
    });
  }

  function bindEvents() {
    el.mapMarkers.addEventListener("click", function (event) {
      const marker = event.target.closest(".map-marker");
      if (marker) {
        const dance = byId(marker.dataset.id);
        if (dance) {
          showDancePanel(dance);
        }
        return;
      }
      const cluster = event.target.closest(".map-cluster");
      if (cluster) {
        const ids = (cluster.dataset.cluster || "").split(",").filter(Boolean);
        showClusterPanel(ids);
      }
    });

    el.mapFull.addEventListener("click", function (event) {
      if (event.target.closest(".map-marker") || event.target.closest(".map-cluster")) {
        return;
      }
      closePanel();
    });

    el.infoPanel.addEventListener("click", function (event) {
      const trigger = event.target.closest("[data-action]");
      if (!trigger) {
        return;
      }
      if (trigger.dataset.action === "close-panel") {
        closePanel();
      } else if (trigger.dataset.action === "detail") {
        openDetail(trigger.dataset.id);
      } else if (trigger.dataset.action === "pick") {
        const dance = byId(trigger.dataset.id);
        if (dance) {
          showDancePanel(dance);
        }
      }
    });

    el.detailContent.addEventListener("click", function (event) {
      const tab = event.target.closest(".detail-tab");
      if (tab) {
        activateTab(tab.dataset.tab);
        return;
      }
      if (event.target.closest('[data-action="close"]')) {
        closeDetail();
      }
    });

    el.detailClose.addEventListener("click", closeDetail);

    el.detailOverlay.addEventListener("click", function (event) {
      if (event.target === el.detailOverlay) {
        closeDetail();
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") {
        return;
      }
      if (!el.detailOverlay.hidden) {
        closeDetail();
      } else {
        closePanel();
      }
    });

    if ("ResizeObserver" in window) {
      const observer = new ResizeObserver(function () {
        layoutMarkers();
      });
      observer.observe(el.mapStage);
    } else {
      window.addEventListener("resize", layoutMarkers);
    }
  }

  function init() {
    if (!dances.length) {
      return;
    }
    renderMap();
    bindEvents();
    layoutMarkers();
    requestAnimationFrame(layoutMarkers);
  }

  init();
})();
