import { Routes, Route, NavLink } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import Register from "./pages/Register";
import Queue from "./pages/Queue";
import Analytics from "./pages/Analytics";
import "./App.css";

function App() {
  return (
    <div className="app">
      <header className="header">
        <div className="header-inner">
          <h1 className="logo">
            <span className="logo-icon">◆</span>
            ER Triage
          </h1>
          <p className="tagline">Supporting staff to prioritise who to see first</p>
          <nav className="nav">
            <NavLink to="/" end>Overview</NavLink>
            <NavLink to="/register">New patient</NavLink>
            <NavLink to="/queue">Queue</NavLink>
            <NavLink to="/analytics">Stats</NavLink>
          </nav>
        </div>
      </header>
      <main className="main">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/register" element={<Register />} />
          <Route path="/queue" element={<Queue />} />
          <Route path="/analytics" element={<Analytics />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
