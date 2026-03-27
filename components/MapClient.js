
"use client";

import React from "react";
import { MapContainer, TileLayer, Marker, Popup, CircleMarker, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const iconCache = new Map();

function makeSvgPin(color = "#8b5cf6") {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="36" height="52" viewBox="0 0 36 52">
      <path d="M18 1C8.6 1 1 8.6 1 18c0 12.2 14.2 26.6 16.1 28.5a1.3 1.3 0 0 0 1.8 0C20.8 44.6 35 30.2 35 18 35 8.6 27.4 1 18 1Z" fill="${color}" stroke="rgba(255,255,255,0.92)" stroke-width="2"/>
      <circle cx="18" cy="18" r="6.5" fill="white" fill-opacity="0.95"/>
    </svg>
  `;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function getPinIcon(color) {
  const safe = color || "#8b5cf6";
  if (!iconCache.has(safe)) {
    iconCache.set(safe, new L.Icon({
      iconUrl: makeSvgPin(safe),
      iconAnchor: [18, 48],
      popupAnchor: [0, -42],
      iconSize: [36, 52]
    }));
  }
  return iconCache.get(safe);
}

function getColorByStatus(item) {
  if (item.source === "search") return "#d1d5db";
  if (item.status === "Pas intéressé") return "#ef4444";
  if (item.status === "Suivi") return "#f59e0b";
  if (item.status === "Closé") return "#22c55e";
  if (item.status === "Test 7 jours") return "#8b5cf6";
  return item.pinColor || "#8b5cf6";
}

function Recenter({ center, zoom = 15 }) {
  const map = useMap();
  React.useEffect(() => {
    if (center?.length === 2) map.setView(center, zoom, { animate: true });
  }, [center, zoom, map]);
  return null;
}

function WatchMap({ onCenterChange }) {
  useMapEvents({
    moveend(e) {
      const c = e.target.getCenter();
      onCenterChange?.([c.lat, c.lng]);
    },
    zoomend(e) {
      const c = e.target.getCenter();
      onCenterChange?.([c.lat, c.lng]);
    }
  });
  return null;
}

function PopupContent({ item, onChangeStatus, onSaveNote, onAddSearchResult, currentNote, setCurrentNote }) {
  return (
    <div style={{ minWidth: 240 }}>
      <strong>{item.name}</strong><br />
      <small>{item.address || "Adresse non disponible"}</small><br />
      {item.phone ? <small>{item.phone}</small> : null}

      <div style={{ display: "grid", gap: 6, marginTop: 10 }}>
        <button onClick={() => item.phone && (window.location.href = `tel:${item.phone}`)}>📞 Appeler</button>
        <button onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&destination=${item.lat},${item.lng}`, "_blank")}>🧭 Itinéraire</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 10 }}>
        <button onClick={() => onChangeStatus(item.id, "Suivi")}>🟠 Suivi</button>
        <button onClick={() => onChangeStatus(item.id, "Closé")}>🟢 Closé</button>
        <button onClick={() => onChangeStatus(item.id, "Pas intéressé")}>🔴 Pas intéressé</button>
        <button onClick={() => onChangeStatus(item.id, "Test 7 jours")}>🟣 Test 7 jours</button>
      </div>

      <textarea
        value={currentNote}
        onChange={(e) => setCurrentNote(e.target.value)}
        placeholder="Ajouter une note..."
        style={{ width: "100%", minHeight: 70, marginTop: 10 }}
      />
      <button onClick={() => onSaveNote(item.id, currentNote)} style={{ width: "100%", marginTop: 6 }}>
        Sauvegarder note
      </button>

      {item.source === "search" ? (
        <button onClick={() => onAddSearchResult(item.id)} style={{ width: "100%", marginTop: 8 }}>
          ➕ Ajouter à mes pins
        </button>
      ) : null}
    </div>
  );
}

function FullscreenTopBar({
  isFullscreen,
  setIsFullscreen,
  nameSearch,
  setNameSearch,
  searchMode,
  setSearchMode,
  mapFilter,
  setMapFilter,
  counts,
  onSearchHere
}) {
  if (!isFullscreen) return null;

  const filters = [
    { key: "all", label: `Tout (${counts.all})` },
    { key: "gray", label: `Gris (${counts.gray})` },
    { key: "suivi", label: `Suivi (${counts.suivi})` },
    { key: "close", label: `Closé (${counts.close})` },
    { key: "nope", label: `Pas intéressé (${counts.nope})` },
    { key: "test", label: `Test 7 jours (${counts.test})` },
  ];

  return (
    <div style={{
      position: "absolute",
      top: 12,
      left: 12,
      right: 12,
      zIndex: 1200,
      display: "grid",
      gap: 10
    }}>
      <div style={{
        display: "grid",
        gridTemplateColumns: "52px minmax(0,1fr) auto auto",
        gap: 10,
        alignItems: "center"
      }}>
        <button
          onClick={() => setIsFullscreen(false)}
          style={{
            height: 52,
            borderRadius: 14,
            background: "#111827",
            color: "white",
            border: "1px solid rgba(255,255,255,0.2)",
            fontSize: 20
          }}
        >
          ✕
        </button>

        <input
          value={nameSearch}
          onChange={(e) => setNameSearch(e.target.value)}
          placeholder="Rechercher une entreprise..."
          style={{
            height: 52,
            borderRadius: 14,
            background: "rgba(17,24,39,0.95)",
            color: "white",
            border: "1px solid rgba(255,255,255,0.2)",
            padding: "0 14px"
          }}
        />

        <button
          onClick={() => setSearchMode("Garages auto")}
          style={{
            height: 52,
            borderRadius: 14,
            background: searchMode === "Garages auto" ? "#6d28d9" : "#111827",
            color: "white",
            border: "1px solid rgba(255,255,255,0.2)",
            padding: "0 12px"
          }}
        >
          Garages
        </button>

        <button
          onClick={() => setSearchMode("Restaurants")}
          style={{
            height: 52,
            borderRadius: 14,
            background: searchMode === "Restaurants" ? "#6d28d9" : "#111827",
            color: "white",
            border: "1px solid rgba(255,255,255,0.2)",
            padding: "0 12px"
          }}
        >
          Restaurants
        </button>

        <button
          onClick={onSearchHere}
          style={{
            height: 52,
            borderRadius: 14,
            background: "#111827",
            color: "white",
            border: "1px solid rgba(255,255,255,0.2)",
            padding: "0 12px"
          }}
        >
          Recherche ici
        </button>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {filters.map((f) => (
          <button
            key={f.key}
            onClick={() => setMapFilter(f.key)}
            style={{
              borderRadius: 999,
              padding: "8px 12px",
              background: mapFilter === f.key ? "#6d28d9" : "rgba(17,24,39,0.95)",
              color: "white",
              border: "1px solid rgba(255,255,255,0.2)"
            }}
          >
            {f.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function MapClient({
  businesses,
  center,
  userLocation,
  onLocate,
  onChangeStatus,
  onSaveNote,
  onAddSearchResult,
  nameSearch,
  setNameSearch,
  searchMode,
  setSearchMode,
  mapFilter,
  setMapFilter,
  counts,
  onSearchHere,
  zoneSearchActive,
  onCenterChange,
}) {
  const [noteDrafts, setNoteDrafts] = React.useState({});
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  React.useEffect(() => {
    const next = {};
    businesses.forEach((b) => { next[b.id] = b.notes || ""; });
    setNoteDrafts(next);
  }, [businesses]);

  return (
    <div style={{
      position: isFullscreen ? "fixed" : "relative",
      inset: isFullscreen ? 0 : "auto",
      width: isFullscreen ? "100vw" : "100%",
      height: isFullscreen ? "100vh" : "100%",
      zIndex: isFullscreen ? 9999 : "auto"
    }}>
      <FullscreenTopBar
        isFullscreen={isFullscreen}
        setIsFullscreen={setIsFullscreen}
        nameSearch={nameSearch}
        setNameSearch={setNameSearch}
        searchMode={searchMode}
        setSearchMode={setSearchMode}
        mapFilter={mapFilter}
        setMapFilter={setMapFilter}
        counts={counts}
        onSearchHere={onSearchHere}
      />

      {zoneSearchActive ? (
        <div style={{
          position: "absolute",
          top: isFullscreen ? 86 : 16,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 1150,
          background: "rgba(17,24,39,0.95)",
          color: "white",
          padding: "10px 16px",
          borderRadius: "999px",
          border: "1px solid rgba(255,255,255,0.2)",
          fontWeight: "bold",
          boxShadow: "0 8px 20px rgba(0,0,0,0.4)"
        }}>
          📍 Recherche dans cette zone
        </div>
      ) : null}

      <MapContainer center={center} zoom={12} scrollWheelZoom style={{ width: "100%", height: "100%" }}>
        <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Recenter center={center} />
        <WatchMap onCenterChange={onCenterChange} />
        {businesses.map((item) => (
          <Marker key={item.id} position={[item.lat, item.lng]} icon={getPinIcon(getColorByStatus(item))}>
            <Popup>
              <PopupContent
                item={item}
                onChangeStatus={onChangeStatus}
                onSaveNote={onSaveNote}
                onAddSearchResult={onAddSearchResult}
                currentNote={noteDrafts[item.id] || ""}
                setCurrentNote={(value) => setNoteDrafts((prev) => ({ ...prev, [item.id]: value }))}
              />
            </Popup>
          </Marker>
        ))}
        {userLocation ? (
          <CircleMarker center={[userLocation.lat, userLocation.lng]} radius={12} pathOptions={{ color: "#60a5fa", fillColor: "#2563eb", fillOpacity: 0.85 }}>
            <Popup>Tu es ici</Popup>
          </CircleMarker>
        ) : null}
      </MapContainer>

      <div style={{
        position: "absolute",
        right: 16,
        bottom: 16,
        zIndex: 1100,
        display: "flex",
        gap: 10
      }}>
        <button
          onClick={() => setIsFullscreen((v) => !v)}
          style={{
            width: 52,
            height: 52,
            borderRadius: "50%",
            background: "#111827",
            color: "white",
            border: "1px solid rgba(255,255,255,0.2)",
            fontSize: 20,
            boxShadow: "0 8px 20px rgba(0,0,0,0.4)"
          }}
          title={isFullscreen ? "Quitter le plein écran" : "Plein écran"}
        >
          {isFullscreen ? "✕" : "⛶"}
        </button>

        <button
          onClick={onLocate}
          style={{
            width: 52,
            height: 52,
            borderRadius: "50%",
            background: "#111827",
            color: "white",
            border: "1px solid rgba(255,255,255,0.2)",
            fontSize: 22,
            boxShadow: "0 8px 20px rgba(0,0,0,0.4)"
          }}
          title="Me localiser"
        >
          📍
        </button>
      </div>
    </div>
  );
}
