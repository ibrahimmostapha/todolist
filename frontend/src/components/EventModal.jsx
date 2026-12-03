import { useEffect, useState } from 'react';

function parseTimeMinutes(timeStr) {
  if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return null;
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

export default function EventModal({
  isOpen,
  mode,
  selectedDate,
  formattedDate,
  dayEvents,
  eventsByDate,
  editingEvent,
  onClose,
  onSave,
  onDelete,
  onSwitchToCreate,
  onSwitchToEdit,
  onSwitchToDay,
}) {
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState(selectedDate);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    setError('');
    setConfirmDeleteId(null);

    if (mode === 'edit' && editingEvent) {
      setTitle(editingEvent.title);
      setEventDate(editingEvent.event_date);
      setStartTime(editingEvent.start_time);
      setEndTime(editingEvent.end_time);
    } else if (mode === 'create') {
      setTitle('');
      setEventDate(selectedDate);
      setStartTime('');
      setEndTime('');
    }
  }, [isOpen, mode, editingEvent, selectedDate]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(e) {
      if (e.key === 'Escape' && !saving && !deletingId) {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, saving, deletingId, onClose]);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmedTitle = title.trim();

    if (!trimmedTitle) {
      setError('Event title is required.');
      return;
    }
    if (trimmedTitle.length > 200) {
      setError('Event title must be 200 characters or fewer.');
      return;
    }
    if (!eventDate) {
      setError('Please select a date.');
      return;
    }
    if (!startTime) {
      setError('Start time is required.');
      return;
    }
    if (!endTime) {
      setError('End time is required.');
      return;
    }

    const startMinutes = parseTimeMinutes(startTime);
    const endMinutes = parseTimeMinutes(endTime);
    if (startMinutes === null || endMinutes === null) {
      setError('Please enter valid start and end times.');
      return;
    }
    if (endMinutes <= startMinutes) {
      setError('End time must be later than start time.');
      return;
    }

    const editingId = mode === 'edit' && editingEvent ? editingEvent.id : null;
    const targetDayEvents = (eventsByDate && eventsByDate[eventDate]) || [];
    const conflictingEvent = targetDayEvents.find((ev) => {
      if (editingId !== null && ev.id === editingId) return false;
      const evStart = parseTimeMinutes(ev.start_time);
      const evEnd = parseTimeMinutes(ev.end_time);
      return evStart !== null && evEnd !== null && evStart < endMinutes && evEnd > startMinutes;
    });

    if (conflictingEvent) {
      setError(
        `This time slot is already reserved by "${conflictingEvent.title}" (${conflictingEvent.start_time} - ${conflictingEvent.end_time}). Please choose a different time.`
      );
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave(
        {
          title: trimmedTitle,
          event_date: eventDate,
          start_time: startTime,
          end_time: endTime,
        },
        editingId
      );
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete(eventId) {
    setDeletingId(eventId);
    setError('');
    try {
      await onDelete(eventId);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  function handleBackdropClick(e) {
    if (e.target === e.currentTarget && !saving && !deletingId) {
      onClose();
    }
  }

  const isFormView = mode === 'create' || mode === 'edit';
  const modalTitle =
    mode === 'edit'
      ? 'Edit Event'
      : mode === 'create'
        ? 'Add New Event'
        : `Events on ${formattedDate}`;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
      onClick={handleBackdropClick}
    >
      <div className="modal-card card">
        <div className="modal-header">
          <div>
            <h2 id="event-modal-title">{modalTitle}</h2>
            {mode !== 'day' && (
              <p className="modal-subtitle">
                {mode === 'edit'
                  ? 'Update the event details below.'
                  : 'Fill in the details for your event.'}
              </p>
            )}
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            disabled={saving || Boolean(deletingId)}
            aria-label="Close modal"
          >
            &times;
          </button>
        </div>

        {isFormView ? (
          <form onSubmit={handleSubmit} className="stack-form" noValidate>
            <div className="form-group">
              <label htmlFor="event-title">Event Title</label>
              <input
                id="event-title"
                type="text"
                placeholder="e.g., Watch a movie"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                autoFocus
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="event-date">Date</label>
              <input
                id="event-date"
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
              />
            </div>

            <div className="time-fields-row">
              <div className="form-group">
                <label htmlFor="event-start-time">Start Time</label>
                <input
                  id="event-start-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="event-end-time">End Time</label>
                <input
                  id="event-end-time"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                />
              </div>
            </div>

            {error && (
              <p className="error-banner" role="alert">
                {error}
              </p>
            )}

            <div className="modal-actions">
              {dayEvents.length > 0 && mode === 'create' && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={onSwitchToDay}
                  disabled={saving}
                >
                  Back to Day Events
                </button>
              )}
              <div className="modal-actions-right">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={onClose}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : mode === 'edit' ? 'Save Changes' : 'Save Event'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="modal-day-view">
            {error && (
              <p className="error-banner" role="alert">
                {error}
              </p>
            )}

            {dayEvents.length === 0 ? (
              <p className="empty-state modal-empty">No events scheduled for this date.</p>
            ) : (
              <div className="event-list">
                {dayEvents.map((ev) => {
                  const isConfirming = confirmDeleteId === ev.id;
                  const isDeleting = deletingId === ev.id;

                  return (
                    <div key={ev.id} className="event-item">
                      <div className="event-item-info">
                        <h3 className="event-item-title">{ev.title}</h3>
                        <span className="event-time-badge">
                          {ev.start_time} &ndash; {ev.end_time}
                        </span>
                      </div>

                      <div className="event-item-actions">
                        {isConfirming ? (
                          <>
                            <span className="confirm-label">Delete?</span>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => handleConfirmDelete(ev.id)}
                              disabled={isDeleting}
                            >
                              {isDeleting ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => setConfirmDeleteId(null)}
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
                              onClick={() => onSwitchToEdit(ev)}
                              disabled={Boolean(deletingId)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => setConfirmDeleteId(ev.id)}
                              disabled={Boolean(deletingId)}
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={onClose}>
                Close
              </button>
              <button type="button" className="btn btn-primary" onClick={onSwitchToCreate}>
                + Add Event
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
