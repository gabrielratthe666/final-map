
"use client";

import React from "react";
import dynamic from "next/dynamic";
import { collection, addDoc, doc, onSnapshot, updateDoc, deleteDoc, serverTimestamp } from "firebase/firestore";
import { db, firebaseEnabled } from "@/lib/firebase";

const MapClient = dynamic(() => import("@/components/MapClient"), { ssr: false });
const defaultCenter = { lat: 45.5017, lng: -73.5673 };

function uid() { return Math.random().toString(36).slice(2, 10); }
function loadLocal(key, fallback) { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; } }
function saveLocal(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
function formatDate(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`; }
function addDays(baseDate, days) { const d = new Date(baseDate); d.setDate(d.getDate() + days); return d; }
function addMonths(baseDate, months) { const d = new Date(baseDate); d.setMonth(d.getMonth() + months); return d; }
function statusBadge(item) {
  if (item.source === "search") return "badge search";
  if (item.status === "Suivi") return "badge suivi";
  if (item.status === "Closé") return "badge close";
  if (item.status === "Pas intéressé") return "badge nope";
  if (item.status === "Test 7 jours") return "badge test";
  return "badge";
}
function initialBusinessForm() {
  return {
    name: "",
    category: "Restaurant",
    phone: "",
    address: "",
    status: "Suivi",
    notes: "",
    pinColor: "#8b5cf6",
    testProduct: "",
    testNotes: "",
    clientComments: [],
  };
}

export default function Page() {
  const [businesses, setBusinesses] = React.useState([]);
  const [appointments, setAppointments] = React.useState([]);
  const [selectedId, setSelectedId] = React.useState(null);
  const [filterText, setFilterText] = React.useState("");
  const [searchMode, setSearchMode] = React.useState("Restaurants");
  const [mapFilter, setMapFilter] = React.useState("all");
  const [userLocation, setUserLocation] = React.useState(null);
  const [center, setCenter] = React.useState([defaultCenter.lat, defaultCenter.lng]);
  const [lastMapCenter, setLastMapCenter] = React.useState([defaultCenter.lat, defaultCenter.lng]);
  const [showBusinessModal, setShowBusinessModal] = React.useState(false);
  const [showAppointmentModal, setShowAppointmentModal] = React.useState(false);
  const [editingBusiness, setEditingBusiness] = React.useState(null);
  const [editingAppointment, setEditingAppointment] = React.useState(null);
  const [commentText, setCommentText] = React.useState("");
  const [commentAuthor, setCommentAuthor] = React.useState("");
  const [commentFeeling, setCommentFeeling] = React.useState("positif");
  const [clickedLatLng, setClickedLatLng] = React.useState(null);
  const [businessForm, setBusinessForm] = React.useState(initialBusinessForm());
  const [appointmentForm, setAppointmentForm] = React.useState({ businessName: "", date: "", time: "", note: "", remindMinutes: 15 });
  const [rightTab, setRightTab] = React.useState("actions");
  const [loadingSearch, setLoadingSearch] = React.useState(false);
  const [zoneSearchActive, setZoneSearchActive] = React.useState(false);
  const [nameSearch, setNameSearch] = React.useState("");
  const [suggestions, setSuggestions] = React.useState([]);
  const [menuState, setMenuState] = React.useState(null);

  React.useEffect(() => {
    if (firebaseEnabled && db) {
      const unsubBusinesses = onSnapshot(collection(db, "businesses"), (snapshot) => {
        const list = snapshot.docs.map((snap) => ({ id: snap.id, ...snap.data() }));
        setBusinesses(list);
        setSelectedId((current) => current || list[0]?.id || null);
      });
      const unsubAppointments = onSnapshot(collection(db, "appointments"), (snapshot) => {
        const list = snapshot.docs.map((snap) => ({ id: snap.id, ...snap.data() }));
        setAppointments(list);
      });
      return () => { unsubBusinesses(); unsubAppointments(); };
    }

    const localBusinesses = loadLocal("sasq_businesses_ultimate", []);
    const localAppointments = loadLocal("sasq_appointments_ultimate", []);
    setBusinesses(localBusinesses);
    setAppointments(localAppointments);
    setSelectedId(localBusinesses[0]?.id || null);
  }, []);

  React.useEffect(() => {
    if (!firebaseEnabled) {
      saveLocal("sasq_businesses_ultimate", businesses);
      saveLocal("sasq_appointments_ultimate", appointments);
    }
  }, [businesses, appointments]);

  React.useEffect(() => {
    if (!("Notification" in window)) return;
    const timer = setInterval(() => {
      if (Notification.permission !== "granted") return;
      const now = new Date();
      appointments.forEach((item) => {
        const key = `notified_${item.id}_${item.date}_${item.time}`;
        const target = new Date(`${item.date}T${item.time}:00`);
        const diffMinutes = Math.round((target.getTime() - now.getTime()) / 60000);
        if (diffMinutes >= 0 && diffMinutes <= Number(item.remindMinutes || 15) && !sessionStorage.getItem(key)) {
          new Notification(`Rappel: ${item.businessName}`, { body: `${item.note || "Rendez-vous"} à ${item.time}` });
          sessionStorage.setItem(key, "1");
        }
      });
    }, 30000);
    return () => clearInterval(timer);
  }, [appointments]);

  React.useEffect(() => {
    if (!nameSearch.trim()) {
      setSuggestions([]);
      return;
    }

    const t = setTimeout(async () => {
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(nameSearch)}`, {
          headers: { Accept: "application/json" }
        });
        const data = await res.json();
        setSuggestions((data || []).map((item, index) => ({
          id: `suggestion-${index}`,
          name: item.display_name?.split(",")[0] || item.display_name || nameSearch,
          address: item.display_name || "",
          lat: Number(item.lat),
          lng: Number(item.lon),
        })));
      } catch {
        setSuggestions([]);
      }
    }, 350);

    return () => clearTimeout(t);
  }, [nameSearch]);

  const counts = React.useMemo(() => ({
    all: businesses.length,
    gray: businesses.filter((b) => b.source === "search").length,
    suivi: businesses.filter((b) => b.status === "Suivi").length,
    close: businesses.filter((b) => b.status === "Closé").length,
    nope: businesses.filter((b) => b.status === "Pas intéressé").length,
    test: businesses.filter((b) => b.status === "Test 7 jours").length,
  }), [businesses]);

  const selectedBusiness = businesses.find((b) => b.id === selectedId) || null;

  const filteredBusinesses = businesses.filter((item) => {
    const hay = `${item.name} ${item.address || ""} ${item.phone || ""}`.toLowerCase();
    const textOk = hay.includes(filterText.toLowerCase());
    if (!textOk) return false;
    if (mapFilter === "gray") return item.source === "search";
    if (mapFilter === "suivi") return item.status === "Suivi";
    if (mapFilter === "close") return item.status === "Closé";
    if (mapFilter === "nope") return item.status === "Pas intéressé";
    if (mapFilter === "test") return item.status === "Test 7 jours";
    return true;
  });

  React.useEffect(() => {
    if (selectedBusiness) setCenter([selectedBusiness.lat, selectedBusiness.lng]);
  }, [selectedBusiness?.id]);

  React.useEffect(() => {
    if (selectedBusiness) {
      setAppointmentForm((prev) => ({ ...prev, businessName: selectedBusiness.name }));
    }
  }, [selectedBusiness?.id]);

  async function geocodeAddress(address) {
    if (!address?.trim()) return null;
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`, {
      headers: { Accept: "application/json" }
    });
    const data = await res.json();
    if (!data?.length) return null;
    return { lat: Number(data[0].lat), lng: Number(data[0].lon) };
  }

  function requestNotifications() {
    if (!("Notification" in window)) return alert("Les notifications ne sont pas supportées sur cet appareil.");
    Notification.requestPermission();
  }

  function locateMe() {
    if (!navigator.geolocation) return alert("La géolocalisation n'est pas supportée.");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = { lat: position.coords.latitude, lng: position.coords.longitude };
        setUserLocation(coords);
        setCenter([coords.lat, coords.lng]);
        setLastMapCenter([coords.lat, coords.lng]);
      },
      () => alert("Impossible de récupérer ta position."),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  function openAddBusinessModal(latlng = null, preset = null) {
    setClickedLatLng(latlng);
    setEditingBusiness(null);
    setBusinessForm(preset ? {
      ...initialBusinessForm(),
      name: preset.name || "",
      category: preset.category || "Restaurant",
      phone: preset.phone || "",
      address: preset.address || "",
      pinColor: preset.category === "Garage auto" ? "#f59e0b" : "#8b5cf6",
    } : initialBusinessForm());
    setShowBusinessModal(true);
  }

  async function persistBusiness(item) {
    if (firebaseEnabled && db) {
      await addDoc(collection(db, "businesses"), { ...item, createdAt: serverTimestamp() });
      return;
    }
    const newItem = { id: uid(), ...item };
    setBusinesses((prev) => [newItem, ...prev]);
    setSelectedId(newItem.id);
  }

  async function updateBusinessPartial(id, patch) {
    if (!id) return;
    if (firebaseEnabled && db) {
      await updateDoc(doc(db, "businesses", id), patch);
      return;
    }
    setBusinesses((prev) => prev.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  async function deleteBusiness(id) {
    if (!id) return;
    if (firebaseEnabled && db) {
      await deleteDoc(doc(db, "businesses", id));
    } else {
      setBusinesses((prev) => prev.filter((item) => item.id !== id));
    }
    setMenuState(null);
  }

  async function persistAppointment(item) {
    if (firebaseEnabled && db) {
      await addDoc(collection(db, "appointments"), { ...item, createdAt: serverTimestamp() });
      return;
    }
    setAppointments((prev) => [{ id: uid(), ...item }, ...prev]);
  }

  async function updateAppointment(id, patch) {
    if (!id) return;
    if (firebaseEnabled && db) {
      await updateDoc(doc(db, "appointments", id), patch);
      return;
    }
    setAppointments((prev) => prev.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  async function deleteAppointment(id) {
    if (!id) return;
    if (firebaseEnabled && db) {
      await deleteDoc(doc(db, "appointments", id));
    } else {
      setAppointments((prev) => prev.filter((item) => item.id !== id));
    }
    setMenuState(null);
  }

  async function createAutoReminder(businessName, dateObj, note, remindMinutes) {
    const payload = { businessName, date: formatDate(dateObj), time: "09:00", note, remindMinutes, autoCreated: true };
    await persistAppointment(payload);
  }

  async function saveBusiness(e) {
    e.preventDefault();

    let finalLat = clickedLatLng?.lat || editingBusiness?.lat || null;
    let finalLng = clickedLatLng?.lng || editingBusiness?.lng || null;

    if ((!finalLat || !finalLng) && businessForm.address?.trim()) {
      const geo = await geocodeAddress(businessForm.address);
      if (geo) {
        finalLat = geo.lat;
        finalLng = geo.lng;
      }
    }

    if (!finalLat || !finalLng) {
      alert("Impossible de placer cette entreprise. Clique sur la carte ou entre une adresse plus précise.");
      return;
    }

    const payload = { ...businessForm, lat: finalLat, lng: finalLng, source: "manual" };

    if (editingBusiness) {
      await updateBusinessPartial(editingBusiness.id, payload);
      setSelectedId(editingBusiness.id);
    } else {
      await persistBusiness(payload);
    }

    setCenter([finalLat, finalLng]);

    if (businessForm.status === "Pas intéressé") {
      await createAutoReminder(businessForm.name || "Entreprise", addMonths(new Date(), 3), "Relance automatique après 3 mois", 60);
    }
    if (businessForm.status === "Test 7 jours") {
      await createAutoReminder(businessForm.name || "Entreprise", addDays(new Date(), 7), "Fin du test 7 jours", 60);
    }

    setBusinessForm(initialBusinessForm());
    setEditingBusiness(null);
    setShowBusinessModal(false);
  }

  async function saveAppointment(e) {
    e.preventDefault();
    const payload = { ...appointmentForm, remindMinutes: Number(appointmentForm.remindMinutes) };

    if (editingAppointment) {
      await updateAppointment(editingAppointment.id, payload);
    } else {
      await persistAppointment(payload);
    }

    setAppointmentForm({ businessName: selectedBusiness?.name || "", date: "", time: "", note: "", remindMinutes: 15 });
    setEditingAppointment(null);
    setShowAppointmentModal(false);
  }

  async function setStatusAndMaybeReminderById(id, status) {
    const item = businesses.find((b) => b.id === id);
    if (!item) return;
    const patch = { status };
    if (item.source === "search") patch.source = "manual";
    await updateBusinessPartial(id, patch);

    if (status === "Pas intéressé") {
      await createAutoReminder(item.name, addMonths(new Date(), 3), "Relance automatique après 3 mois", 60);
    }
    if (status === "Test 7 jours") {
      await createAutoReminder(item.name, addDays(new Date(), 7), "Fin du test 7 jours", 60);
    }
  }

  async function setStatusAndMaybeReminder(status) {
    if (!selectedBusiness) return;
    await setStatusAndMaybeReminderById(selectedBusiness.id, status);
  }

  async function addQuickFollowup(days) {
    if (!selectedBusiness) return;
    await updateBusinessPartial(selectedBusiness.id, { status: "Suivi", source: selectedBusiness.source === "search" ? "manual" : selectedBusiness.source });
    await createAutoReminder(selectedBusiness.name, addDays(new Date(), days), `Suivi automatique ${days} jours`, 60);
  }

  async function savePopupNote(id, note) {
    if (!id) return;
    const selected = businesses.find((b) => b.id === id);
    const patch = { notes: note };
    if (selected?.source === "search") patch.source = "manual";
    await updateBusinessPartial(id, patch);
  }

  async function addClientComment() {
    if (!selectedBusiness || !commentText.trim()) return;
    const nextComments = [
      { date: formatDate(new Date()), author: commentAuthor || "Client", text: commentText.trim(), feeling: commentFeeling },
      ...(selectedBusiness.clientComments || []),
    ];
    await updateBusinessPartial(selectedBusiness.id, { clientComments: nextComments });
    setCommentText("");
    setCommentAuthor("");
    setCommentFeeling("positif");
  }

  async function searchHere() {
    setLoadingSearch(true);
    setZoneSearchActive(true);

    const origin = { lat: lastMapCenter[0], lng: lastMapCenter[1] };
    const radius = 3500;

    const queryPart = searchMode === "Restaurants"
      ? `
        node["amenity"="restaurant"](around:${radius},${origin.lat},${origin.lng});
        way["amenity"="restaurant"](around:${radius},${origin.lat},${origin.lng});
        relation["amenity"="restaurant"](around:${radius},${origin.lat},${origin.lng});
      `
      : `
        node["amenity"="car_repair"](around:${radius},${origin.lat},${origin.lng});
        way["amenity"="car_repair"](around:${radius},${origin.lat},${origin.lng});
        relation["amenity"="car_repair"](around:${radius},${origin.lat},${origin.lng});
        node["shop"="car_repair"](around:${radius},${origin.lat},${origin.lng});
        way["shop"="car_repair"](around:${radius},${origin.lat},${origin.lng});
        relation["shop"="car_repair"](around:${radius},${origin.lat},${origin.lng});
        node["shop"="car"](around:${radius},${origin.lat},${origin.lng});
        way["shop"="car"](around:${radius},${origin.lat},${origin.lng});
      `;

    const overpass = `[out:json][timeout:25];(${queryPart});out center tags 80;`;

    try {
      const res = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: overpass });
      const data = await res.json();
      const result = (data.elements || []).map((el) => ({
        id: `search-${el.type}-${el.id}`,
        name: el.tags?.name || (searchMode === "Restaurants" ? "Restaurant trouvé" : "Garage trouvé"),
        category: searchMode === "Restaurants" ? "Restaurant" : "Garage auto",
        phone: el.tags?.phone || "",
        address: [el.tags?.["addr:housenumber"], el.tags?.["addr:street"], el.tags?.["addr:city"]].filter(Boolean).join(" ") || el.tags?.name || "",
        lat: el.lat || el.center?.lat,
        lng: el.lon || el.center?.lon,
        source: "search",
        status: "",
        notes: "",
        pinColor: "#d1d5db",
        clientComments: [],
        testProduct: "",
        testNotes: "",
      })).filter((item) => item.lat && item.lng);

      const manualOnly = businesses.filter((item) => item.source !== "search");
      setBusinesses([...manualOnly, ...result]);
      if (result[0]) setSelectedId(result[0].id);
    } catch {
      alert("La recherche dans cette zone a échoué.");
    } finally {
      setLoadingSearch(false);
    }
  }

  async function addSuggestionToPins(suggestion) {
    const payload = {
      ...initialBusinessForm(),
      name: suggestion.name,
      address: suggestion.address,
      lat: suggestion.lat,
      lng: suggestion.lng,
      source: "manual",
    };
    await persistBusiness(payload);
    setCenter([suggestion.lat, suggestion.lng]);
    setNameSearch("");
    setSuggestions([]);
  }

  async function addSearchResultToPins(id) {
    const found = businesses.find((b) => b.id === id);
    if (!found) return;
    const payload = {
      ...found,
      source: "manual",
      status: "Suivi",
      pinColor: "#8b5cf6",
    };
    delete payload.id;
    await persistBusiness(payload);
    setCenter([found.lat, found.lng]);
  }

  function callBusiness() {
    if (!selectedBusiness?.phone) return;
    window.location.href = `tel:${selectedBusiness.phone}`;
  }

  function openDirections() {
    if (!selectedBusiness) return;
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${selectedBusiness.lat},${selectedBusiness.lng}`, "_blank");
  }

  function startLongPress(type, item) {
    const timer = setTimeout(() => setMenuState({ type, item }), 550);
    return timer;
  }

  function prepareEditBusiness(item) {
    setEditingBusiness(item);
    setClickedLatLng({ lat: item.lat, lng: item.lng });
    setBusinessForm({
      name: item.name || "",
      category: item.category || "Restaurant",
      phone: item.phone || "",
      address: item.address || "",
      status: item.status || "Suivi",
      notes: item.notes || "",
      pinColor: item.pinColor || "#8b5cf6",
      testProduct: item.testProduct || "",
      testNotes: item.testNotes || "",
      clientComments: item.clientComments || [],
    });
    setShowBusinessModal(true);
    setMenuState(null);
  }

  function prepareEditAppointment(item) {
    setEditingAppointment(item);
    setAppointmentForm({
      businessName: item.businessName || "",
      date: item.date || "",
      time: item.time || "",
      note: item.note || "",
      remindMinutes: Number(item.remindMinutes || 15),
    });
    setShowAppointmentModal(true);
    setMenuState(null);
  }

  return (
    <div className="page">
      <div className="shell">
        <div className="topbar">
          <div className="brand">
            <img
              src="/logo.png"
              alt="SASQ-WASH MAP"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = "https://placehold.co/200x200/2b1647/ffffff?text=SASQ";
              }}
            />
            <div>
              <h1>SASQ-WASH MAP</h1>
              <p>Carte • Prospection • Suivi</p>
            </div>
          </div>
          <div className="top-actions">
            <button className="btn" onClick={requestNotifications}>🔔 Activer notifications</button>
            <button className="btnPrimary" onClick={() => { setEditingAppointment(null); setShowAppointmentModal(true); }}>📅 Prendre rendez-vous</button>
          </div>
        </div>

        <div className="contentGrid">
          <div className="leftColumn">
            <div className="card">
              <h2>Recherche</h2>
              <div className="stack">
                <input
                  className="input"
                  placeholder="Filtrer tes entreprises..."
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                />
                <input
                  className="input"
                  placeholder="Rechercher une entreprise par nom..."
                  value={nameSearch}
                  onChange={(e) => setNameSearch(e.target.value)}
                />
                {suggestions.length ? (
                  <div className="suggestions">
                    {suggestions.map((s) => (
                      <div key={s.id} className="suggestion" onClick={() => addSuggestionToPins(s)}>
                        <strong>{s.name}</strong>
                        <div className="small muted">{s.address}</div>
                      </div>
                    ))}
                  </div>
                ) : null}
                <div className="row">
                  <button className={searchMode === "Restaurants" ? "btnPrimary" : "btn"} onClick={() => setSearchMode("Restaurants")}>Restaurants</button>
                  <button className={searchMode === "Garages auto" ? "btnPrimary" : "btn"} onClick={() => setSearchMode("Garages auto")}>Garages auto</button>
                </div>
                <button className="btnSecondary" onClick={searchHere}>
                  {loadingSearch ? "Recherche..." : "Recherche ici"}
                </button>
              </div>
              <p className="helper">Recherche par nom = ajout automatique à tes pins. Le bouton Recherche ici cherche dans la zone que tu regardes sur la carte.</p>
            </div>

            <div className="card">
              <h2>Carte</h2>
              <div className="mapCard">
                <div className="mapHeader">
                  <div>
                    <strong>Carte interactive</strong>
                    <div className="muted small">Plein écran, GPS, popup complet, filtres et Recherche ici.</div>
                  </div>
                </div>
                <div className="mapBody">
                  <MapClient
                    businesses={filteredBusinesses}
                    center={center}
                    userLocation={userLocation}
                    onLocate={locateMe}
                    onChangeStatus={setStatusAndMaybeReminderById}
                    onSaveNote={savePopupNote}
                    onAddSearchResult={addSearchResultToPins}
                    nameSearch={nameSearch}
                    setNameSearch={setNameSearch}
                    searchMode={searchMode}
                    setSearchMode={setSearchMode}
                    mapFilter={mapFilter}
                    setMapFilter={setMapFilter}
                    counts={counts}
                    onSearchHere={searchHere}
                    zoneSearchActive={zoneSearchActive}
                    onCenterChange={setLastMapCenter}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="rightColumn">
            <div className="card">
              <h2>Entreprises</h2>
              <div className="list">
                {filteredBusinesses.map((item) => {
                  let pressTimer;
                  return (
                    <div
                      key={item.id}
                      className={`item ${item.id === selectedId ? "active" : ""}`}
                      onClick={() => {
                        setSelectedId(item.id);
                        setCenter([item.lat, item.lng]);
                      }}
                      onMouseDown={() => { pressTimer = startLongPress("business", item); }}
                      onMouseUp={() => clearTimeout(pressTimer)}
                      onMouseLeave={() => clearTimeout(pressTimer)}
                      onTouchStart={() => { pressTimer = startLongPress("business", item); }}
                      onTouchEnd={() => clearTimeout(pressTimer)}
                    >
                      <strong>{item.name}</strong>
                      <div><small>{item.category || "Entreprise"}</small></div>
                      <div className={statusBadge(item)}>
                        {item.source === "search" ? "Recherche" : (item.status || "Sans statut")}
                      </div>
                    </div>
                  );
                })}
                {!filteredBusinesses.length ? <div className="muted">Aucune entreprise.</div> : null}
              </div>
            </div>

            <div className="card">
              <h2>Rendez-vous</h2>
              <div className="list">
                {appointments.map((item) => {
                  let pressTimer;
                  return (
                    <div
                      key={item.id}
                      className="item"
                      onMouseDown={() => { pressTimer = startLongPress("appointment", item); }}
                      onMouseUp={() => clearTimeout(pressTimer)}
                      onMouseLeave={() => clearTimeout(pressTimer)}
                      onTouchStart={() => { pressTimer = startLongPress("appointment", item); }}
                      onTouchEnd={() => clearTimeout(pressTimer)}
                    >
                      <strong>{item.time} — {item.businessName}</strong>
                      <div><small>{item.date}</small></div>
                      <div style={{ marginTop: 6 }}>{item.note}</div>
                    </div>
                  );
                })}
                {!appointments.length ? <div className="muted">Aucun rendez-vous.</div> : null}
              </div>
            </div>

            <div className="card">
              <h2>{selectedBusiness?.name || "Actions"}</h2>
              {selectedBusiness ? (
                <>
                  <div className="tabs">
                    <button className={`tab ${rightTab === "actions" ? "active" : ""}`} onClick={() => setRightTab("actions")}>Actions</button>
                    <button className={`tab ${rightTab === "test" ? "active" : ""}`} onClick={() => setRightTab("test")}>Test 7 jours</button>
                    <button className={`tab ${rightTab === "comments" ? "active" : ""}`} onClick={() => setRightTab("comments")}>Commentaires client</button>
                  </div>

                  {rightTab === "actions" ? (
                    <div className="tileGrid">
                      {[
                        { label: "Suivi", color: "#f59e0b", action: () => setStatusAndMaybeReminder("Suivi") },
                        { label: "Closé", color: "#22c55e", action: () => setStatusAndMaybeReminder("Closé") },
                        { label: "Pas intéressé", color: "#ef4444", action: () => setStatusAndMaybeReminder("Pas intéressé") },
                        { label: "Test 7 jours", color: "#8b5cf6", action: () => setStatusAndMaybeReminder("Test 7 jours") },
                        { label: "Appeler", color: "#3b82f6", action: callBusiness },
                        { label: "Itinéraire", color: "#06b6d4", action: openDirections },
                        { label: "Rendez-vous", color: "#eab308", action: () => { setEditingAppointment(null); setShowAppointmentModal(true); } },
                        { label: "Relance 7j", color: "#94a3b8", action: () => addQuickFollowup(7) },
                      ].map((item) => (
                        <button key={item.label} className="tile" onClick={item.action}>
                          <div className="tileDot" style={{ background: item.color }} />
                          {item.label}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {rightTab === "test" ? (
                    <div className="stack">
                      <input className="input" placeholder="Produit en test" value={selectedBusiness.testProduct || ""} onChange={(e) => updateBusinessPartial(selectedBusiness.id, { testProduct: e.target.value })} />
                      <textarea className="textarea" rows={5} placeholder="Notes du test 7 jours" value={selectedBusiness.testNotes || ""} onChange={(e) => updateBusinessPartial(selectedBusiness.id, { testNotes: e.target.value })} />
                    </div>
                  ) : null}

                  {rightTab === "comments" ? (
                    <>
                      <div className="stack" style={{ marginBottom: 12 }}>
                        <input className="input" placeholder="Auteur du commentaire" value={commentAuthor} onChange={(e) => setCommentAuthor(e.target.value)} />
                        <select className="select" value={commentFeeling} onChange={(e) => setCommentFeeling(e.target.value)}>
                          <option value="positif">Positif</option>
                          <option value="neutre">Neutre</option>
                          <option value="negatif">Négatif</option>
                        </select>
                        <textarea className="textarea" rows={4} placeholder="Commentaire client" value={commentText} onChange={(e) => setCommentText(e.target.value)} />
                        <button className="btnPrimary" onClick={addClientComment}>Ajouter commentaire client</button>
                      </div>
                      <div className="list">
                        {(selectedBusiness.clientComments || []).map((comment, idx) => (
                          <div className="comment" key={`${comment.date}-${idx}`}>
                            <div className="commentHead">
                              <span>{comment.author || "Client"}</span>
                              <span>{comment.date} • {comment.feeling}</span>
                            </div>
                            <div>{comment.text}</div>
                          </div>
                        ))}
                        {!(selectedBusiness.clientComments || []).length ? <div className="muted">Aucun commentaire client pour l'instant.</div> : null}
                      </div>
                    </>
                  ) : null}
                </>
              ) : <div className="muted">Choisis une entreprise pour voir ses actions.</div>}
            </div>
          </div>
        </div>
      </div>

      {showBusinessModal ? (
        <div className="modalBackdrop" onClick={() => setShowBusinessModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginTop: 0 }}>{editingBusiness ? "Modifier l'entreprise" : "Ajouter une entreprise"}</h2>
            <form className="stack" onSubmit={saveBusiness}>
              <input className="input" placeholder="Nom de l'entreprise" value={businessForm.name} onChange={(e) => setBusinessForm({ ...businessForm, name: e.target.value })} required />
              <div className="row">
                <select className="select" value={businessForm.category} onChange={(e) => setBusinessForm({ ...businessForm, category: e.target.value })}>
                  <option>Restaurant</option>
                  <option>Garage auto</option>
                </select>
                <select className="select" value={businessForm.status} onChange={(e) => setBusinessForm({ ...businessForm, status: e.target.value })}>
                  <option>Suivi</option>
                  <option>Closé</option>
                  <option>Pas intéressé</option>
                  <option>Test 7 jours</option>
                </select>
              </div>
              <input className="input" placeholder="Téléphone" value={businessForm.phone} onChange={(e) => setBusinessForm({ ...businessForm, phone: e.target.value })} />
              <input className="input" placeholder="Adresse" value={businessForm.address} onChange={(e) => setBusinessForm({ ...businessForm, address: e.target.value })} />
              <div className="stack">
                <label className="muted">Couleur de pin personnalisée</label>
                <div className="colorRow">
                  {["#8b5cf6", "#ef4444", "#22c55e", "#f59e0b", "#3b82f6", "#ec4899"].map((color) => (
                    <button key={color} type="button" className={`colorDot ${businessForm.pinColor === color ? "active" : ""}`} style={{ background: color }} onClick={() => setBusinessForm({ ...businessForm, pinColor: color })} />
                  ))}
                </div>
              </div>
              {businessForm.status === "Test 7 jours" ? (
                <>
                  <input className="input" placeholder="Produit en test" value={businessForm.testProduct} onChange={(e) => setBusinessForm({ ...businessForm, testProduct: e.target.value })} />
                  <textarea className="textarea" rows={4} placeholder="Notes du test" value={businessForm.testNotes} onChange={(e) => setBusinessForm({ ...businessForm, testNotes: e.target.value })} />
                </>
              ) : null}
              <textarea className="textarea" rows={4} placeholder="Notes générales" value={businessForm.notes} onChange={(e) => setBusinessForm({ ...businessForm, notes: e.target.value })} />
              <div className="helper">Position : {clickedLatLng?.lat?.toFixed?.(5) || editingBusiness?.lat?.toFixed?.(5) || "adresse"} / {clickedLatLng?.lng?.toFixed?.(5) || editingBusiness?.lng?.toFixed?.(5) || "adresse"}</div>
              <div className="row">
                <button type="submit" className="btnPrimary">Enregistrer</button>
                <button type="button" className="btn" onClick={() => setShowBusinessModal(false)}>Fermer</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {showAppointmentModal ? (
        <div className="modalBackdrop" onClick={() => setShowAppointmentModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginTop: 0 }}>{editingAppointment ? "Modifier le rendez-vous" : "Prendre un rendez-vous"}</h2>
            <form className="stack" onSubmit={saveAppointment}>
              <input className="input" placeholder="Nom de l'entreprise" value={appointmentForm.businessName} onChange={(e) => setAppointmentForm({ ...appointmentForm, businessName: e.target.value })} required />
              <div className="row">
                <input className="input" type="date" value={appointmentForm.date} onChange={(e) => setAppointmentForm({ ...appointmentForm, date: e.target.value })} required />
                <input className="input" type="time" value={appointmentForm.time} onChange={(e) => setAppointmentForm({ ...appointmentForm, time: e.target.value })} required />
              </div>
              <textarea className="textarea" rows={4} placeholder="Note du rendez-vous" value={appointmentForm.note} onChange={(e) => setAppointmentForm({ ...appointmentForm, note: e.target.value })} />
              <select className="select" value={appointmentForm.remindMinutes} onChange={(e) => setAppointmentForm({ ...appointmentForm, remindMinutes: Number(e.target.value) })}>
                <option value={15}>Rappel 15 min avant</option>
                <option value={30}>Rappel 30 min avant</option>
                <option value={60}>Rappel 1 h avant</option>
              </select>
              <div className="row">
                <button type="submit" className="btnPrimary">Enregistrer le rendez-vous</button>
                <button type="button" className="btn" onClick={() => setShowAppointmentModal(false)}>Fermer</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {menuState ? (
        <div className="modalBackdrop" onClick={() => setMenuState(null)}>
          <div className="menuBox" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>{menuState.type === "business" ? "Entreprise" : "Rendez-vous"}</h3>
            <div className="stack">
              <button
                className="btnPrimary"
                onClick={() => {
                  if (menuState.type === "business") prepareEditBusiness(menuState.item);
                  else prepareEditAppointment(menuState.item);
                }}
              >
                Modifier
              </button>
              <button
                className="btnDanger"
                onClick={() => {
                  if (menuState.type === "business") deleteBusiness(menuState.item.id);
                  else deleteAppointment(menuState.item.id);
                }}
              >
                Supprimer
              </button>
              <button className="btn" onClick={() => setMenuState(null)}>Annuler</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
