import { canvasGet, stripHtml } from '../canvas-client.js';

interface CanvasAnnouncement {
  id: number;
  title: string;
  posted_at: string;
  message: string;
  context_code: string;
}

interface AnnouncementResult {
  id: number;
  title: string;
  posted_at: string;
  body: string;
  course_id: number;
}

export async function listAnnouncements(
  courseIds: number[],
  daysBack: number = 14
): Promise<AnnouncementResult[]> {
  if (courseIds.length === 0) return [];

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - daysBack);

  const contextCodes = courseIds.map((id) => `course_${id}`);

  const params: Record<string, string | string[]> = {
    'context_codes[]': contextCodes,
    start_date: startDate.toISOString().split('T')[0],
    per_page: '50',
  };

  const announcements = await canvasGet<CanvasAnnouncement>(
    '/announcements',
    params
  );

  return announcements.map((a) => {
    const courseIdMatch = a.context_code.match(/^course_(\d+)$/);
    const courseId = courseIdMatch ? parseInt(courseIdMatch[1], 10) : 0;

    return {
      id: a.id,
      title: a.title,
      posted_at: a.posted_at,
      body: stripHtml(a.message),
      course_id: courseId,
    };
  });
}
