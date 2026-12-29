import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { ApiError, handle, json, readJson, requireAuth, str } from "@/lib/api";

/** GET /api/applications — full list with candidate, job, stage history and interviews */
export async function GET(req: Request) {
  return handle(async () => {
    await requireAuth(req);
    const url = new URL(req.url);
    const jobId = url.searchParams.get("jobId") || undefined;
    const candidateId = url.searchParams.get("candidateId") || undefined;
    const stage = url.searchParams.get("stage") || undefined;

    const applications = await db.application.findMany({
      where: { ...(jobId ? { jobId } : {}), ...(candidateId ? { candidateId } : {}), ...(stage ? { stage } : {}) },
      orderBy: { appliedAt: "desc" },
      include: {
        candidate: { select: { id: true, name: true, email: true, phone: true, skills: true, experience: true, location: true, resume: true, resumeName: true } },
        job: { select: { id: true, title: true, location: true, employmentType: true, status: true } },
        history: { orderBy: { changedAt: "asc" } },
        interviews: { orderBy: { date: "desc" } },
      },
    });
    return json(applications);
  });
}

/** POST /api/applications — add a candidate to a job (starts at Applied) */
export async function POST(req: Request) {
  return handle(async () => {
    await requireAuth(req);
    const body = await readJson<{ candidateId?: string; jobId?: string }>(req);
    const candidateId = str(body.candidateId);
    const jobId = str(body.jobId);
    if (!candidateId || !jobId) throw new ApiError(400, "candidateId and jobId are required");

    const application = await db.$transaction(async (tx) => {
      const candidate = await tx.candidate.findUnique({ where: { id: candidateId }, select: { id: true } });
      if (!candidate) throw new ApiError(404, "Candidate not found");
      const job = await tx.job.findUnique({ where: { id: jobId }, select: { status: true } });
      if (!job) throw new ApiError(404, "Job not found");
      if (job.status !== "Open") throw new ApiError(409, "Applications require an open job");
      const duplicate = await tx.application.findUnique({
        where: { candidateId_jobId: { candidateId, jobId } },
        select: { id: true },
      });
      if (duplicate) throw new ApiError(409, "This candidate is already applied to this job");
      return tx.application.create({
        data: {
          candidateId,
          jobId,
          stage: "Applied",
          status: "Active",
          history: { create: { previousStage: "", newStage: "Applied" } },
        },
        include: {
          candidate: { select: { id: true, name: true, email: true, phone: true, skills: true, experience: true, location: true, resume: true, resumeName: true } },
          job: { select: { id: true, title: true, location: true, employmentType: true, status: true } },
          history: true,
          interviews: true,
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return json(application, 201);
  });
}
