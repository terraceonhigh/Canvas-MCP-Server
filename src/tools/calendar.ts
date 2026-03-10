import { canvasGet } from '../canvas-client.js';

interface CanvasCalendarEvent {
  id: number;
  title: string;
  start_at: string;
  end_at: string | null;
  context_code: string;
  assignment?: {
    id: number;
    course_id: number;
    points_possible: number;
    submission_types: string[];
  };
  html_url: string;
}

interface UpcomingEvent {
  id: number;
  title: string;
  start_at: string;
  end_at: string | null;
  course_id: number | null;
  assignment_id: number | null;
  points_possible: number | null;
  submission_types: string[];
  url: string;
}

export async function listUpcoming(daysAhead: number = 14): Promise<UpcomingEvent[]> {
  const now = new Date();
  const future = new Date(now);
  future.setDate(future.getDate() + daysAhead);

  const events = await canvasGet<CanvasCalendarEvent>('/calendar_events', {
    type: 'assignment',
    start_date: now.toISOString().split('T')[0],
    end_date: future.toISOString().split('T')[0],
    per_page: '50',
  });

  return events.map((event) => {
    const courseIdMatch = event.context_code.match(/^course_(\d+)$/);
    const courseId = courseIdMatch ? parseInt(courseIdMatch[1], 10) : null;

    return {
      id: event.id,
      title: event.title,
      start_at: event.start_at,
      end_at: event.end_at,
      course_id: courseId,
      assignment_id: event.assignment?.id ?? null,
      points_possible: event.assignment?.points_possible ?? null,
      submission_types: event.assignment?.submission_types ?? [],
      url: event.html_url,
    };
  });
}
