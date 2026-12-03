import { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../api';
import EventModal from '../components/EventModal';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function pad2(num) {
  return String(num).padStart(2, '0');
}

function toDateKey(year, monthIndex, day) {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function getTodayKey() {
  const now = new Date();
  return toDateKey(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatLongDate(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function sortEvents(list) {
  return [...list].sort((a, b) => {
    if (a.event_date !== b.event_date) {
      return a.event_date.localeCompare(b.event_date);
    }
    if (a.start_time !== b.start_time) {
      return a.start_time.localeCompare(b.start_time);
    }
    return a.id - b.id;
  });
}

function buildCalendarCells(year, monthIndex) {
  const firstDay = new Date(year, monthIndex, 1);
  const leadingEmpty = (firstDay.getDay() + 6) % 7; // Monday = 0 ... Sunday = 6
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < leadingEmpty; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({
      day,
      dateKey: toDateKey(year, monthIndex, day),
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export default function EventsPage() {
  const todayKey = useMemo(() => getTodayKey(), []);
  const initialDate = useMemo(() => new Date(), []);

  const [currentYear, setCurrentYear] = useState(initialDate.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(initialDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayKey);

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create'); // 'day' | 'create' | 'edit'
  const [editingEvent, setEditingEvent] = useState(null);

  const [panelConfirmDeleteId, setPanelConfirmDeleteId] = useState(null);
  const [panelDeletingId, setPanelDeletingId] = useState(null);

  async function loadEvents() {
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest('/events');
      setEvents(sortEvents(data.events));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEvents();
  }, []);

  const eventsByDate = useMemo(() => {
    const grouped = {};
    for (const ev of events) {
      if (!grouped[ev.event_date]) {
        grouped[ev.event_date] = [];
      }
      grouped[ev.event_date].push(ev);
    }
    return grouped;
  }, [events]);

  const calendarCells = useMemo(
    () => buildCalendarCells(currentYear, currentMonth),
    [currentYear, currentMonth]
  );

  const currentMonthPrefix = `${currentYear}-${pad2(currentMonth + 1)}-`;
  const monthEventCount = useMemo(
    () => events.filter((ev) => ev.event_date.startsWith(currentMonthPrefix)).length,
    [events, currentMonthPrefix]
  );

  const selectedDayEvents = eventsByDate[selectedDate] || [];

  function handlePrevMonth() {
    if (currentMonth === 0) {
      setCurrentYear((y) => y - 1);
      setCurrentMonth(11);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (currentMonth === 11) {
      setCurrentYear((y) => y + 1);
      setCurrentMonth(0);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  }

  function handleDateClick(dateKey) {
    setSelectedDate(dateKey);
    setPanelConfirmDeleteId(null);
    setEditingEvent(null);

    const existingForDay = eventsByDate[dateKey] || [];
    setModalMode(existingForDay.length > 0 ? 'day' : 'create');
    setModalOpen(true);
  }

  function handleOpenCreateModal() {
    setEditingEvent(null);
    setModalMode('create');
    setModalOpen(true);
  }

  function handleOpenEditModal(ev) {
    setSelectedDate(ev.event_date);
    setEditingEvent(ev);
    setModalMode('edit');
    setModalOpen(true);
  }

  async function handleSaveEvent(payload, eventId) {
    let savedEvent;
    if (eventId) {
      const data = await apiRequest(`/events/${eventId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      savedEvent = data.event;
      setEvents((prev) =>
        sortEvents(prev.map((ev) => (ev.id === eventId ? savedEvent : ev)))
      );
    } else {
      const data = await apiRequest('/events', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      savedEvent = data.event;
      setEvents((prev) => sortEvents([...prev, savedEvent]));
    }

    setSelectedDate(savedEvent.event_date);
    const [savedYear, savedMonth] = savedEvent.event_date.split('-').map(Number);
    setCurrentYear(savedYear);
    setCurrentMonth(savedMonth - 1);
  }

  async function handleDeleteEvent(eventId) {
    await apiRequest(`/events/${eventId}`, { method: 'DELETE' });
    setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
  }

  async function handlePanelConfirmDelete(eventId) {
    setPanelDeletingId(eventId);
    setError('');
    try {
      await handleDeleteEvent(eventId);
      setPanelConfirmDeleteId(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setPanelDeletingId(null);
    }
  }

  return (
    <section className="events-page">
      <div className="page-header">
        <div>
          <h1>Calendar &amp; Events</h1>
          <p className="subtitle">
            Select any date to view scheduled events or add a new one.
          </p>
        </div>

        <div className="events-header-actions">
          <div className="stats-bar" aria-label="Event summary">
            <div className="stat-pill">
              <span className="stat-value">{monthEventCount}</span>
              <span className="stat-label">This Month</span>
            </div>
            <div className="stat-pill">
              <span className="stat-value">{events.length}</span>
              <span className="stat-label">Total</span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleOpenCreateModal}
          >
            + Add Event
          </button>
        </div>
      </div>

      {error && (
        <div className="error-banner events-error-row" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadEvents}
          >
            Retry
          </button>
        </div>
      )}

      <div className="card calendar-card">
        <div className="calendar-toolbar">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handlePrevMonth}
            aria-label="Previous month"
          >
            &larr; Prev
          </button>

          <h2 className="calendar-month-title">
            {MONTH_NAMES[currentMonth]} {currentYear}
          </h2>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleNextMonth}
            aria-label="Next month"
          >
            Next &rarr;
          </button>
        </div>

        {loading ? (
          <div className="empty-state">Loading your calendar...</div>
        ) : (
          <>
            <div className="calendar-weekdays" aria-hidden="true">
              {WEEKDAYS.map((dayName) => (
                <div key={dayName} className="calendar-weekday">
                  {dayName}
                </div>
              ))}
            </div>

            <div className="calendar-grid" role="grid" aria-label="Monthly calendar">
              {calendarCells.map((cell, index) => {
                if (!cell) {
                  return <div key={`empty-${index}`} className="calendar-cell calendar-cell-empty" />;
                }

                const dayEvents = eventsByDate[cell.dateKey] || [];
                const isToday = cell.dateKey === todayKey;
                const isSelected = cell.dateKey === selectedDate;
                const hasEvents = dayEvents.length > 0;
                const visiblePreview = dayEvents.slice(0, 2);
                const hiddenCount = dayEvents.length - visiblePreview.length;

                const cellClasses = [
                  'calendar-cell',
                  hasEvents ? 'has-events' : '',
                  isToday ? 'is-today' : '',
                  isSelected ? 'is-selected' : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    className={cellClasses}
                    onClick={() => handleDateClick(cell.dateKey)}
                    aria-label={`${formatLongDate(cell.dateKey)}${
                      hasEvents
                        ? `, ${dayEvents.length} ${dayEvents.length === 1 ? 'event' : 'events'}`
                        : ''
                    }`}
                  >
                    <div className="calendar-cell-top">
                      <span className="calendar-day-number">{cell.day}</span>
                      {hasEvents && (
                        <span className="calendar-event-count" title={`${dayEvents.length} event(s)`}>
                          {dayEvents.length}
                        </span>
                      )}
                    </div>

                    {hasEvents && (
                      <div className="calendar-cell-events">
                        {visiblePreview.map((ev) => (
                          <span key={ev.id} className="calendar-event-chip">
                            <span className="calendar-event-chip-time">{ev.start_time}</span>{' '}
                            {ev.title}
                          </span>
                        ))}
                        {hiddenCount > 0 && (
                          <span className="calendar-more-label">+{hiddenCount} more</span>
                        )}
                      </div>
                    )}

                    {hasEvents && <span className="calendar-mobile-dot" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      <div className="card selected-day-card">
        <div className="selected-day-header">
          <div>
            <h2>Events on {formatLongDate(selectedDate)}</h2>
            <p className="subtitle">
              {selectedDayEvents.length === 0
                ? 'No events scheduled for this date.'
                : `${selectedDayEvents.length} ${
                    selectedDayEvents.length === 1 ? 'event' : 'events'
                  } scheduled`}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleOpenCreateModal}
          >
            + Add Event
          </button>
        </div>

        {loading ? (
          <div className="empty-state">Loading events...</div>
        ) : selectedDayEvents.length === 0 ? (
          <div className="empty-state selected-day-empty">
            Click any date on the calendar or &ldquo;Add Event&rdquo; to schedule an event.
          </div>
        ) : (
          <div className="event-list">
            {selectedDayEvents.map((ev) => {
              const isConfirming = panelConfirmDeleteId === ev.id;
              const isDeleting = panelDeletingId === ev.id;

              return (
                <article key={ev.id} className="event-item">
                  <div className="event-item-info">
                    <h3 className="event-item-title">{ev.title}</h3>
                    <span className="event-time-badge">
                      {ev.start_time} &ndash; {ev.end_time}
                    </span>
                  </div>

                  <div className="event-item-actions">
                    {isConfirming ? (
                      <>
                        <span className="confirm-label">Delete this event?</span>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => handlePanelConfirmDelete(ev.id)}
                          disabled={isDeleting}
                        >
                          {isDeleting ? 'Deleting...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setPanelConfirmDeleteId(null)}
                          disabled={isDeleting}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => handleOpenEditModal(ev)}
                          disabled={Boolean(panelDeletingId)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => setPanelConfirmDeleteId(ev.id)}
                          disabled={Boolean(panelDeletingId)}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <EventModal
        isOpen={modalOpen}
        mode={modalMode}
        selectedDate={selectedDate}
        formattedDate={formatLongDate(selectedDate)}
        dayEvents={selectedDayEvents}
        eventsByDate={eventsByDate}
        editingEvent={editingEvent}
        onClose={() => {
          setModalOpen(false);
          setEditingEvent(null);
        }}
        onSave={handleSaveEvent}
        onDelete={handleDeleteEvent}
        onSwitchToCreate={() => {
          setEditingEvent(null);
          setModalMode('create');
        }}
        onSwitchToEdit={(ev) => {
          setEditingEvent(ev);
          setModalMode('edit');
        }}
        onSwitchToDay={() => {
          setEditingEvent(null);
          setModalMode('day');
        }}
      />
    </section>
  );
}
