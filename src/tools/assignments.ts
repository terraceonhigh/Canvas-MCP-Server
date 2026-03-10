import { canvasGet, canvasGetSingle, stripHtml } from '../canvas-client.js';

interface CanvasRubricCriteria {
  description: string;
  points: number;
}

interface CanvasRubric {
  criteria: CanvasRubricCriteria[];
}

interface CanvasAssignment {
  id: number;
  name: string;
  due_at: string | null;
  points_possible: number;
  submission_types: string[];
  course_id: number;
  description: string | null;
  rubric?: CanvasRubric;
  rubric_settings?: { title: string };
  html_url: string;
}

interface AssignmentSummary {
  id: number;
  name: string;
  due_at: string | null;
  points_possible: number;
  submission_types: string[];
  course_id: number;
}

interface AssignmentDetail {
  id: number;
  name: string;
  due_at: string | null;
  points_possible: number;
  submission_types: string[];
  course_id: number;
  description: string;
  rubric_title: string | null;
  url: string;
}

export async function listAssignments(
  courseId: number,
  daysAhead: number = 14
): Promise<AssignmentSummary[]> {
  const clampedDays = Math.min(Math.max(daysAhead, 1), 90);
  const now = new Date();
  const future = new Date(now);
  future.setDate(future.getDate() + clampedDays);

  const assignments = await canvasGet<CanvasAssignment>(
    `/courses/${courseId}/assignments`,
    {
      order_by: 'due_at',
      'bucket': 'future',
    }
  );

  const todayStr = now.toISOString();
  const futureStr = future.toISOString();

  return assignments
    .filter((a) => {
      if (!a.due_at) return false;
      return a.due_at >= todayStr && a.due_at <= futureStr;
    })
    .map((a) => ({
      id: a.id,
      name: a.name,
      due_at: a.due_at,
      points_possible: a.points_possible,
      submission_types: a.submission_types,
      course_id: courseId,
    }));
}

export async function getAssignment(
  courseId: number,
  assignmentId: number
): Promise<AssignmentDetail> {
  const assignment = await canvasGetSingle<CanvasAssignment>(
    `/courses/${courseId}/assignments/${assignmentId}`
  );

  return {
    id: assignment.id,
    name: assignment.name,
    due_at: assignment.due_at,
    points_possible: assignment.points_possible,
    submission_types: assignment.submission_types,
    course_id: courseId,
    description: stripHtml(assignment.description),
    rubric_title: assignment.rubric_settings?.title ?? null,
    url: assignment.html_url,
  };
}
