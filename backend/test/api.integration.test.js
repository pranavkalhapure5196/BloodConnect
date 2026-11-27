import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const testDatabaseConfigured = Boolean(
  process.env.TEST_DB_NAME && /_test$/i.test(process.env.TEST_DB_NAME)
);

test("authenticated API workflows enforce sessions, roles, persistence, and hospital verification", {
  skip: testDatabaseConfigured ? false : "Set TEST_DB_* variables and initialize a dedicated *_test database."
}, async () => {
  process.env.NODE_ENV = "test";
  process.env.FRONTEND_ORIGIN = "http://localhost:5173";
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.COOKIE_NAME = "bloodconnect_session";

  const [{ app }, { pool }] = await Promise.all([
    import("../src/server.js"),
    import("../src/config/db.js")
  ]);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}/api`;
  const suffix = randomBytes(8).toString("hex");
  const donorEmail = `donor-${suffix}@example.test`;
  const adminEmail = `admin-${suffix}@example.test`;
  const userEmail = `user-${suffix}@example.test`;
  const password = "Test-Only-Password-123!";
  const testHospitalIds = [];
  const cookieJars = {
    donor: new Map(),
    admin: new Map(),
    user: new Map()
  };

  function rememberCookies(jar, response) {
    const setCookies = typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [response.headers.get("set-cookie")].filter(Boolean);
    for (const header of setCookies) {
      const [pair] = header.split(";");
      const separator = pair.indexOf("=");
      if (separator > 0) jar.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
  }

  async function api(path, { jar, method = "GET", body, csrfToken, includeCookies = true } = {}) {
    const headers = { Origin: process.env.FRONTEND_ORIGIN };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (csrfToken) headers["X-CSRF-Token"] = csrfToken;
    if (includeCookies && jar?.size) {
      headers.Cookie = [...jar.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
    }
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    rememberCookies(jar || new Map(), response);
    return response;
  }

  async function bootstrapCsrf(jar) {
    const response = await api("/auth/csrf", { jar });
    assert.equal(response.status, 200);
    return (await response.json()).csrfToken;
  }

  async function login(jar, email) {
    const csrfToken = await bootstrapCsrf(jar);
    const response = await api("/auth/login", {
      jar,
      method: "POST",
      csrfToken,
      body: { email, password }
    });
    return { response, csrfToken };
  }

  let hospitalId;
  let unverifiedHospitalId;
  let requestId;
  try {
    const [hospitalResult] = await pool.execute(
      `INSERT INTO hospitals (name, address, city, state, is_verified, is_active)
       VALUES (?, ?, ?, ?, 1, 1)`,
      [`Test Centre ${suffix}`, "Test-only address", "Test City", "Test State"]
    );
    hospitalId = hospitalResult.insertId;
    testHospitalIds.push(hospitalId);
    const [unverifiedHospitalResult] = await pool.execute(
      `INSERT INTO hospitals (name, address, city, state, is_verified, is_active)
       VALUES (?, ?, ?, ?, 0, 1)`,
      [`Unverified Test Centre ${suffix}`, "Test-only address", "Test City", "Test State"]
    );
    unverifiedHospitalId = unverifiedHospitalResult.insertId;
    testHospitalIds.push(unverifiedHospitalId);

    const donorCsrf = await bootstrapCsrf(cookieJars.donor);
    const missingCsrf = await api("/auth/register", {
      jar: cookieJars.donor,
      method: "POST",
      body: { name: "Test Donor", email: donorEmail, password }
    });
    assert.equal(missingCsrf.status, 403);

    const registration = await api("/auth/register", {
      jar: cookieJars.donor,
      method: "POST",
      csrfToken: donorCsrf,
      body: { name: "Test Donor", email: donorEmail, password, role: "ADMIN" }
    });
    assert.equal(registration.status, 201);
    assert.equal((await registration.json()).user.role, "USER");

    const duplicate = await api("/auth/register", {
      jar: cookieJars.donor,
      method: "POST",
      csrfToken: donorCsrf,
      body: { name: "Test Donor", email: donorEmail, password }
    });
    assert.equal(duplicate.status, 409);

    cookieJars.user.set("bloodconnect_session", "invalid-session-token");
    const invalidSession = await api("/auth/me", { jar: cookieJars.user });
    assert.equal(invalidSession.status, 401);
    cookieJars.user.set("bloodconnect_session", jwt.sign(
      {},
      process.env.JWT_SECRET,
      { subject: "1", expiresIn: -1, issuer: "bloodconnect-api" }
    ));
    const expiredSession = await api("/auth/me", { jar: cookieJars.user });
    assert.equal(expiredSession.status, 401);

    const invalidLogin = await api("/auth/login", {
      jar: cookieJars.user,
      method: "POST",
      csrfToken: await bootstrapCsrf(cookieJars.user),
      body: { email: donorEmail, password: "wrong-password" }
    });
    assert.equal(invalidLogin.status, 401);

    const donorSession = await api("/auth/me", { jar: cookieJars.donor });
    assert.equal(donorSession.status, 200);
    assert.equal((await donorSession.json()).user.role, "USER");

    const roleUpdate = await api("/auth/role", {
      jar: cookieJars.donor,
      method: "PATCH",
      csrfToken: donorCsrf,
      body: { role: "DONOR" }
    });
    assert.equal(roleUpdate.status, 200);

    const donorProfile = await api("/donors/profile", {
      jar: cookieJars.donor,
      method: "PUT",
      csrfToken: donorCsrf,
      body: {
        bloodGroup: "O+",
        city: "Test City",
        state: "Test State",
        phone: "+1 555 0100",
        isAvailable: true
      }
    });
    assert.equal(donorProfile.status, 200);
    const savedProfile = await api("/donors/profile", { jar: cookieJars.donor });
    assert.equal((await savedProfile.json()).profile.blood_group, "O+");

    const hospitals = await api("/hospitals", { jar: cookieJars.donor });
    assert.equal((await hospitals.json()).hospitals.some((hospital) => hospital.id === hospitalId), true);

    const scheduledAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const appointment = await api("/appointments", {
      jar: cookieJars.donor,
      method: "POST",
      csrfToken: donorCsrf,
      body: { hospitalId, scheduledAt }
    });
    assert.equal(appointment.status, 201);
    const appointmentId = (await appointment.json()).id;
    const pastAppointment = await api("/appointments", {
      jar: cookieJars.donor,
      method: "POST",
      csrfToken: donorCsrf,
      body: { hospitalId, scheduledAt: new Date(Date.now() - 60_000).toISOString() }
    });
    assert.equal(pastAppointment.status, 400);
    const unverifiedAppointment = await api("/appointments", {
      jar: cookieJars.donor,
      method: "POST",
      csrfToken: donorCsrf,
      body: { hospitalId: unverifiedHospitalId, scheduledAt }
    });
    assert.equal(unverifiedAppointment.status, 404);
    const appointments = await api("/appointments/mine", { jar: cookieJars.donor });
    assert.equal((await appointments.json()).appointments.some((item) => item.id === appointmentId), true);

    const donorCannotCreateRequest = await api("/requests", {
      jar: cookieJars.donor,
      method: "POST",
      csrfToken: donorCsrf,
      body: {
        patientName: "Test Patient",
        bloodGroup: "O+",
        unitsNeeded: 2,
        hospitalName: "Test Hospital",
        city: "Test City",
        urgency: "HIGH",
        contactPhone: "+1 555 0101"
      }
    });
    assert.equal(donorCannotCreateRequest.status, 403);

    const unauthorizedAdmin = await api("/admin/dashboard", { jar: cookieJars.donor });
    assert.equal(unauthorizedAdmin.status, 403);

    const recipientRole = await api("/auth/role", {
      jar: cookieJars.donor,
      method: "PATCH",
      csrfToken: donorCsrf,
      body: { role: "RECIPIENT" }
    });
    assert.equal(recipientRole.status, 200);

    const requestResponse = await api("/requests", {
      jar: cookieJars.donor,
      method: "POST",
      csrfToken: donorCsrf,
      body: {
        patientName: "Test Patient",
        bloodGroup: "O+",
        unitsNeeded: 2,
        hospitalName: "Test Hospital",
        city: "Test City",
        urgency: "HIGH",
        contactPhone: "+1 555 0101"
      }
    });
    assert.equal(requestResponse.status, 201);
    requestId = (await requestResponse.json()).id;

    const requestList = await api("/requests/mine", { jar: cookieJars.donor });
    assert.equal((await requestList.json()).requests.some((item) => item.id === requestId), true);

    const adminHash = await bcrypt.hash(password, 4);
    await pool.execute(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES (?, ?, ?, 'ADMIN')`,
      ["Test Administrator", adminEmail, adminHash]
    );
    const adminLogin = await login(cookieJars.admin, adminEmail);
    assert.equal(adminLogin.response.status, 200);
    const adminCsrf = adminLogin.csrfToken;

    const newHospital = await api("/admin/hospitals", {
      jar: cookieJars.admin,
      method: "POST",
      csrfToken: adminCsrf,
      body: {
        name: `Admin Test Centre ${suffix}`,
        address: "Test-only address",
        city: "Test City",
        state: "Test State"
      }
    });
    assert.equal(newHospital.status, 201);
    const newHospitalId = (await newHospital.json()).id;
    testHospitalIds.push(newHospitalId);
    const verification = await api(`/admin/hospitals/${newHospitalId}`, {
      jar: cookieJars.admin,
      method: "PATCH",
      csrfToken: adminCsrf,
      body: { isVerified: true }
    });
    assert.equal(verification.status, 200);
    const verifiedHospitals = await api("/hospitals", { jar: cookieJars.donor });
    assert.equal((await verifiedHospitals.json()).hospitals.some((item) => item.id === newHospitalId), true);

    const dashboard = await api("/admin/dashboard", { jar: cookieJars.admin });
    assert.equal(dashboard.status, 200);
    assert.equal((await dashboard.json()).totalDonors >= 1, true);

    for (const path of ["/admin/users", "/admin/donors", "/admin/requests", "/admin/hospitals", "/admin/appointments"]) {
      const response = await api(path, { jar: cookieJars.admin });
      assert.equal(response.status, 200, `${path} should be available to an administrator`);
    }

    const approveRequest = await api(`/admin/requests/${requestId}/status`, {
      jar: cookieJars.admin,
      method: "PATCH",
      csrfToken: adminCsrf,
      body: { status: "APPROVED" }
    });
    assert.equal(approveRequest.status, 200);
    const fulfillRequest = await api(`/admin/requests/${requestId}/status`, {
      jar: cookieJars.admin,
      method: "PATCH",
      csrfToken: adminCsrf,
      body: { status: "FULFILLED" }
    });
    assert.equal(fulfillRequest.status, 200);

    const confirmAppointment = await api(`/admin/appointments/${appointmentId}/status`, {
      jar: cookieJars.admin,
      method: "PATCH",
      csrfToken: adminCsrf,
      body: { status: "CONFIRMED" }
    });
    assert.equal(confirmAppointment.status, 200);
    const completeAppointment = await api(`/admin/appointments/${appointmentId}/status`, {
      jar: cookieJars.admin,
      method: "PATCH",
      csrfToken: adminCsrf,
      body: { status: "COMPLETED" }
    });
    assert.equal(completeAppointment.status, 200);

    const [adminRows] = await pool.execute("SELECT id FROM users WHERE email = ?", [adminEmail]);
    assert.equal(adminRows.length, 1);
    const disableSelf = await api(`/admin/users/${adminRows[0].id}/status`, {
      jar: cookieJars.admin,
      method: "PATCH",
      csrfToken: adminCsrf,
      body: { isActive: false }
    });
    assert.equal(disableSelf.status, 400);

    const [recipientRows] = await pool.execute("SELECT id FROM users WHERE email = ?", [donorEmail]);
    assert.equal(recipientRows.length, 1);
    const recipientId = recipientRows[0].id;
    const disableUser = await api(`/admin/users/${recipientId}/status`, {
      jar: cookieJars.admin,
      method: "PATCH",
      csrfToken: adminCsrf,
      body: { isActive: false }
    });
    assert.equal(disableUser.status, 200);
    const disabledSession = await api("/auth/me", { jar: cookieJars.donor });
    assert.equal(disabledSession.status, 401);

    const logout = await api("/auth/logout", {
      jar: cookieJars.donor,
      method: "POST",
      csrfToken: donorCsrf
    });
    assert.equal(logout.status, 204);
    const loggedOutSession = await api("/auth/me", { jar: cookieJars.donor });
    assert.equal(loggedOutSession.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [testUsers] = await connection.execute(
        "SELECT id FROM users WHERE email IN (?, ?, ?)",
        [donorEmail, adminEmail, userEmail]
      );
      const userIds = testUsers.map((user) => user.id);
      if (userIds.length) {
        const placeholders = userIds.map(() => "?").join(", ");
        await connection.execute(`DELETE FROM appointments WHERE donor_id IN (${placeholders})`, userIds);
        await connection.execute(`DELETE FROM blood_requests WHERE created_by IN (${placeholders})`, userIds);
        await connection.execute(`DELETE FROM donation_records WHERE donor_id IN (${placeholders}) OR verified_by IN (${placeholders})`, [...userIds, ...userIds]);
        await connection.execute(`DELETE FROM donor_profiles WHERE user_id IN (${placeholders})`, userIds);
      }
      if (testHospitalIds.length) {
        const placeholders = testHospitalIds.map(() => "?").join(", ");
        await connection.execute(`DELETE FROM appointments WHERE hospital_id IN (${placeholders})`, testHospitalIds);
        await connection.execute(`DELETE FROM donation_records WHERE hospital_id IN (${placeholders})`, testHospitalIds);
        await connection.execute(`DELETE FROM hospitals WHERE id IN (${placeholders})`, testHospitalIds);
      }
      await connection.execute("DELETE FROM users WHERE email IN (?, ?, ?)", [donorEmail, adminEmail, userEmail]);
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
      await pool.end();
    }
  }
});
