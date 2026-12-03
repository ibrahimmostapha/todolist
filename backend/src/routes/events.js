const express = require('express');
const { pool } = require('../db');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

router.use(authMiddleware);

const EVENT_SELECT_COLUMNS = `
  id,
  title,
  TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date,
  TO_CHAR(start_time, 'HH24:MI') AS start_time,
  TO_CHAR(end_time, 'HH24:MI') AS end_time,
  created_at,
  updated_at
`;

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_REGEX = /^(\d{4})-(\d{2})$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

function isValidDateString(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_REGEX.exec(value.trim());
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseTimeToMinutes(value) {
  if (typeof value !== 'string') return null;
  const match = TIME_REGEX.exec(value.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] ? Number(match[3]) : 0;
  return {
    normalized: `${match[1]}:${match[2]}`,
    totalSeconds: hours * 3600 + minutes * 60 + seconds,
  };
}

function validateEventInput({ title, event_date, start_time, end_time }) {
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (!cleanTitle) {
    return { error: 'Event title is required.' };
  }
  if (cleanTitle.length > 200) {
    return { error: 'Event title must be 200 characters or fewer.' };
  }

  const cleanDate = typeof event_date === 'string' ? event_date.trim() : '';
  if (!cleanDate) {
    return { error: 'Event date is required.' };
  }
  if (!isValidDateString(cleanDate)) {
    return { error: 'Please provide a valid date in YYYY-MM-DD format.' };
  }

  const parsedStart = parseTimeToMinutes(start_time);
  if (!parsedStart) {
    return { error: 'Please provide a valid start time in HH:MM format.' };
  }

  const parsedEnd = parseTimeToMinutes(end_time);
  if (!parsedEnd) {
    return { error: 'Please provide a valid end time in HH:MM format.' };
  }

  if (parsedEnd.totalSeconds <= parsedStart.totalSeconds) {
    return { error: 'End time must be later than start time.' };
  }

  return {
    data: {
      title: cleanTitle,
      event_date: cleanDate,
      start_time: parsedStart.normalized,
      end_time: parsedEnd.normalized,
    },
  };
}

router.get('/', async (req, res, next) => {
  try {
    const { date, month } = req.query;
    const params = [req.user.id];
    let whereClause = 'WHERE user_id = $1';

    if (date !== undefined) {
      if (!isValidDateString(date)) {
        return res.status(400).json({ error: 'Invalid date filter. Use YYYY-MM-DD format.' });
      }
      params.push(date.trim());
      whereClause += ` AND event_date = $${params.length}`;
    } else if (month !== undefined) {
      const match = typeof month === 'string' ? MONTH_REGEX.exec(month.trim()) : null;
      const monthNum = match ? Number(match[2]) : 0;
      if (!match || monthNum < 1 || monthNum > 12) {
        return res.status(400).json({ error: 'Invalid month filter. Use YYYY-MM format.' });
      }
      const yearNum = Number(match[1]);
      const startDate = `${match[1]}-${match[2]}-01`;
      const nextMonthYear = monthNum === 12 ? yearNum + 1 : yearNum;
      const nextMonth = monthNum === 12 ? 1 : monthNum + 1;
      const endDate = `${nextMonthYear}-${String(nextMonth).padStart(2, '0')}-01`;
      params.push(startDate, endDate);
      whereClause += ` AND event_date >= $${params.length - 1} AND event_date < $${params.length}`;
    }

    const result = await pool.query(
      `SELECT ${EVENT_SELECT_COLUMNS}
       FROM events
       ${whereClause}
       ORDER BY event_date ASC, start_time ASC, id ASC`,
      params
    );

    return res.status(200).json({ events: result.rows });
  } catch (err) {
    return next(err);
  }
});

async function findOverlappingEvent(userId, eventDate, startTime, endTime, excludeEventId = null) {
  const params = [userId, eventDate, endTime, startTime];
  let excludeClause = '';

  if (excludeEventId !== null) {
    params.push(excludeEventId);
    excludeClause = ` AND id <> $${params.length}`;
  }

  const result = await pool.query(
    `SELECT id, title,
            TO_CHAR(start_time, 'HH24:MI') AS start_time,
            TO_CHAR(end_time, 'HH24:MI') AS end_time
     FROM events
     WHERE user_id = $1
       AND event_date = $2
       AND start_time < $3::time
       AND end_time > $4::time${excludeClause}
     ORDER BY start_time ASC
     LIMIT 1`,
    params
  );

  return result.rows[0] || null;
}

router.post('/', async (req, res, next) => {
  try {
    const { data, error } = validateEventInput({
      title: req.body.title,
      event_date: req.body.event_date,
      start_time: req.body.start_time,
      end_time: req.body.end_time,
    });

    if (error) {
      return res.status(400).json({ error });
    }

    const conflict = await findOverlappingEvent(
      req.user.id,
      data.event_date,
      data.start_time,
      data.end_time
    );
    if (conflict) {
      return res.status(409).json({
        error: `This time slot is already reserved by "${conflict.title}" (${conflict.start_time} - ${conflict.end_time}). Please choose a different time.`,
      });
    }

    const result = await pool.query(
      `INSERT INTO events (user_id, title, event_date, start_time, end_time)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${EVENT_SELECT_COLUMNS}`,
      [req.user.id, data.title, data.event_date, data.start_time, data.end_time]
    );

    return res.status(201).json({ event: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const eventId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      return res.status(400).json({ error: 'Invalid event ID.' });
    }

    const hasUpdates =
      req.body.title !== undefined ||
      req.body.event_date !== undefined ||
      req.body.start_time !== undefined ||
      req.body.end_time !== undefined;

    if (!hasUpdates) {
      return res.status(400).json({ error: 'No valid fields provided to update.' });
    }

    const existingResult = await pool.query(
      `SELECT ${EVENT_SELECT_COLUMNS}
       FROM events
       WHERE id = $1 AND user_id = $2`,
      [eventId, req.user.id]
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    const existing = existingResult.rows[0];
    const { data, error } = validateEventInput({
      title: req.body.title !== undefined ? req.body.title : existing.title,
      event_date: req.body.event_date !== undefined ? req.body.event_date : existing.event_date,
      start_time: req.body.start_time !== undefined ? req.body.start_time : existing.start_time,
      end_time: req.body.end_time !== undefined ? req.body.end_time : existing.end_time,
    });

    if (error) {
      return res.status(400).json({ error });
    }

    const conflict = await findOverlappingEvent(
      req.user.id,
      data.event_date,
      data.start_time,
      data.end_time,
      eventId
    );
    if (conflict) {
      return res.status(409).json({
        error: `This time slot is already reserved by "${conflict.title}" (${conflict.start_time} - ${conflict.end_time}). Please choose a different time.`,
      });
    }

    const result = await pool.query(
      `UPDATE events
       SET title = $1, event_date = $2, start_time = $3, end_time = $4, updated_at = NOW()
       WHERE id = $5 AND user_id = $6
       RETURNING ${EVENT_SELECT_COLUMNS}`,
      [data.title, data.event_date, data.start_time, data.end_time, eventId, req.user.id]
    );

    return res.status(200).json({ event: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const eventId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      return res.status(400).json({ error: 'Invalid event ID.' });
    }

    const result = await pool.query(
      'DELETE FROM events WHERE id = $1 AND user_id = $2 RETURNING id',
      [eventId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    return res.status(200).json({ message: 'Event deleted.', id: result.rows[0].id });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
