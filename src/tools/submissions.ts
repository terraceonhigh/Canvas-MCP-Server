import { canvasGetSingle } from '../canvas-client.js';

interface CanvasSubmission {
  id: number;
  assignment_id: number;
  score: number | null;
  grade: string | null;
  submitted_at: string | null;
  graded_at: string | null;
  late: boolean;
  missing: boolean;
  workflow_state: string;
}

interface SubmissionResult {
  assignment_id: number;
  score: number | null;
  grade: string | null;
  submitted_at: string | null;
  graded_at: string | null;
  late: boolean;
  missing: boolean;
  workflow_state: string;
}

interface CanvasUser {
  id: number;
  name: string;
  email: string;
  login_id: string;
}

interface WhoAmIResult {
  id: number;
  name: string;
  email: string;
  login_id: string;
}

export async function getSubmission(
  courseId: number,
  assignmentId: number
): Promise<SubmissionResult> {
  const submission = await canvasGetSingle<CanvasSubmission>(
    `/courses/${courseId}/assignments/${assignmentId}/submissions/self`
  );

  return {
    assignment_id: submission.assignment_id,
    score: submission.score,
    grade: submission.grade,
    submitted_at: submission.submitted_at,
    graded_at: submission.graded_at,
    late: submission.late,
    missing: submission.missing,
    workflow_state: submission.workflow_state,
  };
}

export async function whoami(): Promise<WhoAmIResult> {
  const user = await canvasGetSingle<CanvasUser>('/users/self');

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    login_id: user.login_id,
  };
}
