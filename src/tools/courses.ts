import { canvasGet } from '../canvas-client.js';

interface CanvasTerm {
  id: number;
  name: string;
}

interface CanvasCourse {
  id: number;
  name: string;
  course_code: string;
  enrollment_state?: string;
  term?: CanvasTerm;
}

interface CourseResult {
  id: number;
  name: string;
  course_code: string;
  term_name: string | null;
}

export async function listCourses(): Promise<CourseResult[]> {
  const courses = await canvasGet<CanvasCourse>('/courses', {
    enrollment_state: 'active',
    'include[]': 'term',
  });

  return courses.map((course) => ({
    id: course.id,
    name: course.name,
    course_code: course.course_code,
    term_name: course.term?.name ?? null,
  }));
}
