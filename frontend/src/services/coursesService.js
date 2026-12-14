const configuredApiUrl = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");
const normalizedApiUrl = configuredApiUrl.replace(/\/api(?:\/api)+$/i, "/api");
const API_BASE_URL = normalizedApiUrl.endsWith("/api") ? normalizedApiUrl : `${normalizedApiUrl}/api`;

async function request(path, options = {}) {
  const token = localStorage.getItem("authToken");
  const res = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function getCourses(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
  );
  const query = new URLSearchParams(cleanParams).toString();
  const data = await request(`/courses${query ? `?${query}` : ""}`);
  return data?.courses ?? [];
}

export async function getCoursesPaginated(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
  );
  const query = new URLSearchParams(cleanParams).toString();
  return request(`/courses${query ? `?${query}` : ""}`);
}

export async function getCourseById(courseId) {
  const data = await request(`/courses/${courseId}`);
  return data?.course ?? null;
}

export async function enrollInCourseApi(courseId) {
  return request("/courses/enroll", {
    method: "POST",
    body: JSON.stringify({ courseId }),
  });
}

export async function getMyEnrollmentsApi() {
  const data = await request("/courses/enrollments");
  return data?.enrollments ?? [];
}

export async function getRecommendedCoursesForSkills(skills = []) {
  if (!Array.isArray(skills) || skills.length === 0) return [];
  try {
    const data = await getCoursesPaginated({ skills: skills.join(","), limit: 6 });
    return data?.courses ?? [];
  } catch {
    return [];
  }
}
