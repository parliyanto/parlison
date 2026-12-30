import React from "react";
import "./App.css";
import ApiDocs from "./components/ApiDocs";
import Editor from "./components/Editor";
import MyJson from "./components/MyJson";
import SqlEditor from "./components/SqlEditor";

const PAGES = { "/api": ApiDocs, "/my": MyJson, "/sql": SqlEditor };

export default function App() {
  const path = window.location.pathname.replace(/(.)\/$/, "$1");
  const Page = PAGES[path] || Editor;
  const link = (href, label, active) => (
    <a className={`nav-btn ${active ? "current" : ""}`} href={href}>{label}</a>
  );
  return (
    <div className="App">
      <header className="top-navbar left-aligned">
        <a className="app-name" href="/">
          <img src={`${process.env.PUBLIC_URL}/favicon.svg`} alt="" width="30" height="30" />
          Parlison
        </a>
        <nav className="nav-actions">
          {link("/", "New")}
          {link("/my", "My JSON", path === "/my")}
          {link("/sql", "SQL Editor", path === "/sql")}
          {link("/api", "API", path === "/api")}
        </nav>
      </header>
      <Page />
    </div>
  );
}
