import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/signin');
  }

  return (
    <header className="navbar">
      <div className={`navbar-inner ${user ? 'navbar-authed' : ''}`}>
        <Link to={user ? '/todos' : '/signin'} className="brand">
          <span className="brand-dot" aria-hidden="true" />
          TaskFlow version 2
        </Link>

        {user ? (
          <>
            <nav className="nav-tabs" aria-label="Main navigation">
              <NavLink
                to="/todos"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                To-Do List
              </NavLink>
              <NavLink
                to="/events"
                className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              >
                Events
              </NavLink>
            </nav>

            <div className="nav-account">
              <span className="nav-user">Hi, {user.name}</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>
                Logout
              </button>
            </div>
          </>
        ) : (
          <nav className="nav-links" aria-label="Main navigation">
            <NavLink
              to="/signin"
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              Sign In
            </NavLink>
            <NavLink
              to="/signup"
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              Sign Up
            </NavLink>
          </nav>
        )}
      </div>
    </header>
  );
}
