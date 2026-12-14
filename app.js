const API = "https://api.freeprojectapi.com/api/EmployeeApp";
const LOGIN_PAGE = "loginpage.html";
const PAGE_SIZE = 8;

let departments = [];
let designations = [];
let employees = [];
let filteredEmployees = [];
let currentPage = 1;

function getEl(id) {
  return document.getElementById(id);
}

function getIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get("id");
}

function getUserRole() {
  return localStorage.getItem("staffhub_role"); // "admin" | "employee" | null
}

function isAdmin() {
  return getUserRole() === "admin";
}

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// SweetAlert2 alert function (Dark theme)
function showAlert(type, message) {
  let icon = "info";
  let title = "Info";

  if (type === "success") {
    icon = "success";
    title = "Success";
  } else if (type === "danger" || type === "error") {
    icon = "error";
    title = "Error";
  } else if (type === "warning") {
    icon = "warning";
    title = "Warning";
  }

  if (typeof Swal !== "undefined") {
    return Swal.fire({
      icon: icon,
      title: title,
      text: message,
      background: "#12161f",
      color: "#f8fafc",
      confirmButtonColor: "#2563eb"
    });
  }

  alert(`${title}: ${message}`);
  return Promise.resolve();
}

// =====================================================
// GLOBAL UI, TOPBAR SEARCH & ROLE PERMISSIONS
// =====================================================
function setupGlobalUI(page) {
  const role = getUserRole();

  // Logout button
  const logoutLink = document.querySelector(".side-foot a");
  if (logoutLink) {
    logoutLink.addEventListener("click", function (e) {
      e.preventDefault();
      localStorage.removeItem("staffhub_role");
      window.location.href = LOGIN_PAGE;
    });
  }

  if (page === "login") return true;

  // Redirect to login if not logged in
  if (!role) {
    window.location.href = LOGIN_PAGE;
    return false;
  }

  // Block Employee from Add/Edit page
  if (role === "employee" && page === "form") {
    showAlert("warning", "Access denied! Employees cannot add or edit records.").then(function () {
      window.location.href = "employees.html";
    });
    return false;
  }

  // Update UI for Employee role
  if (role === "employee") {
    const meAvatar = document.querySelector(".me .avatar");
    const meName = document.querySelector(".me b");
    const meRole = document.querySelector(".me span");
    if (meAvatar) meAvatar.textContent = "EM";
    if (meName) meName.textContent = "Employee User";
    if (meRole) meRole.textContent = "Staff (View Only)";

    // Hide Add Employee link in sidebar
    document.querySelectorAll('.side-nav a[href="add-employee.html"]').forEach((link) => {
      if (link.parentElement) link.parentElement.style.display = "none";
    });

    // Hide Add / Edit buttons across pages
    document.querySelectorAll('a[href^="add-employee.html"]').forEach((btn) => {
      btn.style.display = "none";
    });
  }

  // Global Topbar Search (Enter to jump to employees page with search query)
  const topSearchInput = document.querySelector(".top-search input");
  if (topSearchInput) {
    topSearchInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        const q = topSearchInput.value.trim();
        if (page === "employees" && getEl("searchInput")) {
          getEl("searchInput").value = q;
          filterEmployees();
        } else {
          window.location.href = "employees.html" + (q ? "?q=" + encodeURIComponent(q) : "");
        }
      }
    });
  }

  return true;
}

// Date 12 Mar 2021
function formatDate(dateText) {
  if (!dateText) return "-";
  const date = new Date(dateText);
  if (isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

// Salary 50,000
function formatSalary(salary) {
  const num = Number(salary);
  if (isNaN(num)) return "-";
  return "LKR " + num.toLocaleString("en-US");
}

function getInitials(name) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  let letters = parts[0].charAt(0);
  if (parts.length > 1) {
    letters += parts[parts.length - 1].charAt(0);
  }
  return letters.toUpperCase();
}

// Badge
function getTypeBadge(type) {
  let badgeClass = "b-part";
  if (type === "Permanent") badgeClass = "b-perm";
  if (type === "Contract") badgeClass = "b-contract";
  return `<span class="badge-ui ${badgeClass}">${escapeHtml(type || "-")}</span>`;
}

// Select dropdown
function fillDropdown(selectEl, list, idField, nameField, defaultText) {
  if (!selectEl) return;
  let html = `<option value="">${escapeHtml(defaultText)}</option>`;
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    html += `<option value="${escapeHtml(item[idField])}">${escapeHtml(item[nameField])}</option>`;
  }
  selectEl.innerHTML = html;
}

// Departments & Designations API load
async function loadDepartmentsAndDesignations() {
  const deptRes = await fetch(API + "/GetDepartments");
  if (!deptRes.ok) throw new Error("Failed to load departments");
  departments = await deptRes.json();

  designations = [];
  for (let i = 0; i < departments.length; i++) {
    const deptId = departments[i].departmentId;
    const desigRes = await fetch(API + "/GetDesignationsByDeptId?deptId=" + encodeURIComponent(deptId));
    if (!desigRes.ok) continue;
    const desigList = await desigRes.json();

    for (let j = 0; j < desigList.length; j++) {
      desigList[j].deptId = deptId;
      designations.push(desigList[j]);
    }
  }
}

function findDeptName(id) {
  for (let i = 0; i < departments.length; i++) {
    if (String(departments[i].departmentId) === String(id)) {
      return departments[i].departmentName;
    }
  }
  return "-";
}

function findDesigName(id) {
  for (let i = 0; i < designations.length; i++) {
    if (String(designations[i].designationId) === String(id)) {
      return designations[i].designationName;
    }
  }
  return "-";
}

async function fetchEmployeeById(id) {
  let res = await fetch(API + "/" + encodeURIComponent(id));
  if (!res.ok) {
    res = await fetch(API + "/GetEmployeeById?id=" + encodeURIComponent(id));
  }
  if (!res.ok) {
    throw new Error("Employee not found (Status " + res.status + ")");
  }
  return await res.json();
}

async function deleteEmployeeRequest(id) {
  const encodedId = encodeURIComponent(id);
  const endpoints = [
    { url: `${API}/DeleteEmployee?id=${encodedId}`, method: "DELETE" },
    { url: `${API}/DeleteEmployee/${encodedId}`, method: "DELETE" },
    { url: `${API}/${encodedId}`, method: "DELETE" },
    { url: `${API}/DeleteEmployee?id=${encodedId}`, method: "POST" }
  ];

  let lastErrorText = "";
  for (const ep of endpoints) {
    const res = await fetch(ep.url, { method: ep.method });
    if (res.ok) {
      return true;
    }
    lastErrorText = await res.text();
  }

  throw new Error(lastErrorText || "Could not delete employee.");
}

// =====================================================
// 1. LOGIN PAGE (loginpage.html)
// =====================================================
function initLoginPage() {
  const form = getEl("loginForm");
  if (!form) return;

  // Toggle password visibility
  const toggleBtn = getEl("togglePass");
  const passInput = getEl("password");
  if (toggleBtn && passInput) {
    toggleBtn.addEventListener("click", function () {
      const isPass = passInput.type === "password";
      passInput.type = isPass ? "text" : "password";
      toggleBtn.innerHTML = isPass ? '<i class="bi bi-eye-slash"></i>' : '<i class="bi bi-eye"></i>';
    });
  }

  // Quick Demo Fill buttons
  document.querySelectorAll(".demo-pill").forEach((pill) => {
    pill.addEventListener("click", function () {
      getEl("username").value = pill.dataset.user;
      getEl("password").value = pill.dataset.pass;
    });
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();

    const username = getEl("username").value.trim();
    const password = getEl("password").value.trim();

    if (!username || !password) {
      showAlert("warning", "Please enter both username and password.");
      return;
    }

    if (username === "admin" && password === "1234") {
      localStorage.setItem("staffhub_role", "admin");
      showAlert("success", "Welcome Admin! Full access enabled.").then(function () {
        window.location.href = "index.html";
      });
    } else if (username === "employee" && password === "456") {
      localStorage.setItem("staffhub_role", "employee");
      showAlert("success", "Welcome Employee! View-only mode enabled.").then(function () {
        window.location.href = "index.html";
      });
    } else {
      showAlert("danger", "Invalid username or password!");
    }
  });
}

// =====================================================
// 2. DASHBOARD PAGE (index.html)
// =====================================================
async function initDashboardPage() {
  try {
    await loadDepartmentsAndDesignations();

    const empRes = await fetch(API + "/GetEmployees");
    if (!empRes.ok) throw new Error("Failed to load employees");
    employees = await empRes.json();

    const totalEmp = employees.length;
    const totalDept = departments.length;
    const totalDesig = designations.length;
    const permCount = employees.filter((e) => e.employeeType === "Permanent").length;
    const permPct = totalEmp ? Math.round((permCount / totalEmp) * 100) : 0;

    // Stat cards
    getEl("statEmployees").textContent = totalEmp;
    getEl("trendEmployees").textContent = "Active workforce";
    getEl("statDepartments").textContent = totalDept;
    getEl("trendDepartments").textContent = "Operational units";
    getEl("statDesignations").textContent = totalDesig;
    getEl("trendDesignations").textContent = "Defined job roles";
    getEl("statPermanent").textContent = permCount;
    getEl("trendPermanent").textContent = `${permPct}% of total staff`;

    // Recent employees (latest 5)
    const recentBody = getEl("recentBody");
    const recentList = [...employees].slice(-5).reverse();
    if (recentList.length === 0) {
      recentBody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">No employees found.</td></tr>';
    } else {
      recentBody.innerHTML = recentList
        .map((e, i) => {
          const avClass = "av-" + ((i % 6) + 1);
          return `
            <tr>
              <td>
                <div class="emp">
                  <div class="avatar ${avClass}">${escapeHtml(getInitials(e.fullName))}</div>
                  <div>
                    <a href="employee-details.html?id=${encodeURIComponent(e.employeeId)}"><b>${escapeHtml(e.fullName)}</b></a>
                    <span>${escapeHtml(e.email || "-")}</span>
                  </div>
                </div>
              </td>
              <td>${escapeHtml(findDeptName(e.departmentId))}</td>
              <td>${escapeHtml(findDesigName(e.designationId))}</td>
              <td>${getTypeBadge(e.employeeType)}</td>
              <td>${formatDate(e.dateOfJoining)}</td>
            </tr>
          `;
        })
        .join("");
    }

    // Department distribution
    const distEl = getEl("deptDistribution");
    if (departments.length === 0) {
      distEl.innerHTML = '<span class="text-muted small">No departments available.</span>';
    } else {
      distEl.innerHTML = departments
        .map((d) => {
          const count = employees.filter((e) => String(e.departmentId) === String(d.departmentId)).length;
          const pct = totalEmp ? Math.round((count / totalEmp) * 100) : 0;
          return `
            <div class="dist-row">
              <div class="top">
                <div>${escapeHtml(d.departmentName)}</div>
                <span>${count} (${pct}%)</span>
              </div>
              <div class="progress">
                <div class="progress-bar" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join("");
    }

    // New hires per month (Last 6 months)
    const barsEl = getEl("hiresBars");
    const labelsEl = getEl("hiresLabels");
    const now = new Date();
    const months = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const count = employees.filter((emp) => {
        if (!emp.dateOfJoining) return false;
        const jd = new Date(emp.dateOfJoining);
        return !isNaN(jd.getTime()) && jd.getFullYear() === d.getFullYear() && jd.getMonth() === d.getMonth();
      }).length;
      months.push({
        label: d.toLocaleDateString("en-US", { month: "short" }),
        count: count
      });
    }

    const maxCount = Math.max(...months.map((m) => m.count), 1);
    barsEl.innerHTML = months
      .map((m) => {
        const heightPct = m.count > 0 ? Math.max(Math.round((m.count / maxCount) * 100), 14) : 8;
        const dimClass = m.count === 0 ? "dim" : "";
        return `
          <div class="bar-col" title="${m.label}: ${m.count} hires">
            <span class="bar-val">${m.count}</span>
            <div class="bar-fill ${dimClass}" style="height:${heightPct}%"></div>
          </div>
        `;
      })
      .join("");
    labelsEl.innerHTML = months.map((m) => `<span>${m.label}</span>`).join("");

    // Employee Type Mix
    const contractCount = employees.filter((e) => e.employeeType === "Contract").length;
    const partCount = employees.filter((e) => e.employeeType === "Part-time").length;
    const pPct = totalEmp ? (permCount / totalEmp) * 100 : 0;
    const cPct = totalEmp ? (contractCount / totalEmp) * 100 : 0;
    const ptPct = totalEmp ? (partCount / totalEmp) * 100 : 0;

    getEl("typeMix").innerHTML = `
      <i style="width:${pPct}%;background:#22c55e"></i>
      <i style="width:${cPct}%;background:#f59e0b"></i>
      <i style="width:${ptPct}%;background:#38bdf8"></i>
    `;
    getEl("typeLegend").innerHTML = `
      <span><em style="background:#22c55e"></em>Permanent: <b>${permCount}</b></span>
      <span><em style="background:#f59e0b"></em>Contract: <b>${contractCount}</b></span>
      <span><em style="background:#38bdf8"></em>Part-time: <b>${partCount}</b></span>
    `;

    // Gender Mix
    const maleCount = employees.filter((e) => e.gender === "Male").length;
    const femaleCount = employees.filter((e) => e.gender === "Female").length;
    const otherCount = employees.filter((e) => e.gender && e.gender !== "Male" && e.gender !== "Female").length;
    const mPct = totalEmp ? (maleCount / totalEmp) * 100 : 0;
    const fPct = totalEmp ? (femaleCount / totalEmp) * 100 : 0;
    const oPct = totalEmp ? (otherCount / totalEmp) * 100 : 0;

    getEl("genderMix").innerHTML = `
      <i style="width:${mPct}%;background:#2563eb"></i>
      <i style="width:${fPct}%;background:#ec4899"></i>
      <i style="width:${oPct}%;background:#8b5cf6"></i>
    `;
    getEl("genderLegend").innerHTML = `
      <span><em style="background:#2563eb"></em>Male: <b>${maleCount}</b></span>
      <span><em style="background:#ec4899"></em>Female: <b>${femaleCount}</b></span>
      <span><em style="background:#8b5cf6"></em>Other: <b>${otherCount}</b></span>
    `;
  } catch (err) {
    showAlert("danger", "Error loading dashboard: " + err.message);
  }
}

// =====================================================
// 3. EMPLOYEES LIST, PAGINATION & DELETE (employees.html)
// =====================================================
async function initEmployeesPage() {
  try {
    await loadDepartmentsAndDesignations();

    const empRes = await fetch(API + "/GetEmployees");
    if (!empRes.ok) throw new Error("Failed to load employees");
    employees = await empRes.json();

    fillDropdown(getEl("filterDept"), departments, "departmentId", "departmentName", "All departments");
    fillDropdown(getEl("filterDesig"), designations, "designationId", "designationName", "All designations");

    // Pre-fill search if redirected from Topbar search
    const urlParams = new URLSearchParams(window.location.search);
    const initialQuery = urlParams.get("q");
    if (initialQuery) {
      getEl("searchInput").value = initialQuery;
    }

    filterEmployees();

    getEl("searchInput").addEventListener("input", filterEmployees);
    getEl("filterDept").addEventListener("change", function () {
      updateDesignationsBySelectedDept();
      filterEmployees();
    });
    getEl("filterDesig").addEventListener("change", filterEmployees);
    getEl("filterType").addEventListener("change", filterEmployees);
    getEl("btnFilter").addEventListener("click", function (e) {
      e.preventDefault();
      filterEmployees();
    });

    // Pagination clicks
    getEl("pagination").addEventListener("click", function (e) {
      const pageLink = e.target.closest("[data-page]");
      if (!pageLink) return;
      e.preventDefault();
      const targetPage = Number(pageLink.dataset.page);
      if (targetPage >= 1) {
        currentPage = targetPage;
        renderEmployeesPage();
      }
    });

    // Delete button (Admin only)
    getEl("empBody").addEventListener("click", async function (e) {
      const delBtn = e.target.closest(".act-del");
      if (!delBtn) return;

      e.preventDefault();

      if (!isAdmin()) {
        showAlert("warning", "Only Admin can delete employees.");
        return;
      }

      const id = delBtn.dataset.id;
      const empRecord = employees.find((item) => String(item.employeeId) === String(id));
      const name = empRecord?.fullName || delBtn.dataset.name || `EMP-${id}`;

      const confirmResult = typeof Swal !== "undefined"
        ? await Swal.fire({
            icon: "warning",
            title: "Are you sure?",
            text: `Do you want to delete "${name}"?`,
            background: "#12161f",
            color: "#f8fafc",
            showCancelButton: true,
            confirmButtonColor: "#dc2626",
            confirmButtonText: "Yes, delete",
            cancelButtonText: "Cancel"
          })
        : { isConfirmed: confirm(`Delete ${name}?`) };

      if (!confirmResult.isConfirmed) return;

      delBtn.classList.add("disabled");
      try {
        await deleteEmployeeRequest(id);
        employees = employees.filter((item) => String(item.employeeId) !== String(id));
        filterEmployees();
        await showAlert("success", `${name} deleted successfully.`);
      } catch (err) {
        delBtn.classList.remove("disabled");
        showAlert("danger", "Could not delete employee. " + err.message);
      }
    });
  } catch (err) {
    showAlert("danger", "Error loading employees: " + err.message);
  }
}

function updateDesignationsBySelectedDept() {
  const selectedDept = getEl("filterDept").value;
  if (!selectedDept) {
    fillDropdown(getEl("filterDesig"), designations, "designationId", "designationName", "All designations");
    return;
  }

  const filteredDesigs = designations.filter((d) => String(d.deptId) === String(selectedDept));
  fillDropdown(getEl("filterDesig"), filteredDesigs, "designationId", "designationName", "All designations");
}

function filterEmployees() {
  const search = getEl("searchInput").value.trim().toLowerCase();
  const dept = getEl("filterDept").value;
  const desig = getEl("filterDesig").value;
  const type = getEl("filterType").value;

  filteredEmployees = employees.filter((emp) => {
    const nameMatch = (emp.fullName || "").toLowerCase().includes(search);
    const emailMatch = (emp.email || "").toLowerCase().includes(search);
    const idMatch = String(emp.employeeId || "").toLowerCase().includes(search) || (`emp-${emp.employeeId}`).includes(search);
    const textOk = search === "" || nameMatch || emailMatch || idMatch;

    const deptOk = dept === "" || String(emp.departmentId) === dept;
    const desigOk = desig === "" || String(emp.designationId) === desig;
    const typeOk = type === "" || type === "All types" || emp.employeeType === type;

    return textOk && deptOk && desigOk && typeOk;
  });

  currentPage = 1;
  renderEmployeesPage();
}

function renderEmployeesPage() {
  const total = filteredEmployees.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (currentPage > totalPages) currentPage = totalPages;

  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const endIdx = Math.min(startIdx + PAGE_SIZE, total);
  const pageItems = filteredEmployees.slice(startIdx, endIdx);

  getEl("showingText").textContent =
    total === 0
      ? "Showing 0 to 0 of 0 employees"
      : `Showing ${startIdx + 1} to ${endIdx} of ${total} employees`;

  showEmployeesTable(pageItems, startIdx);
  renderPagination(totalPages);
}

function renderPagination(totalPages) {
  const pagEl = getEl("pagination");
  if (!pagEl) return;

  if (totalPages <= 1) {
    pagEl.innerHTML = "";
    return;
  }

  let html = `
    <li class="page-item ${currentPage === 1 ? "disabled" : ""}">
      <a class="page-link" href="#" data-page="${currentPage - 1}" aria-label="Previous">&laquo;</a>
    </li>
  `;

  for (let p = 1; p <= totalPages; p++) {
    html += `
      <li class="page-item ${p === currentPage ? "active" : ""}">
        <a class="page-link" href="#" data-page="${p}">${p}</a>
      </li>
    `;
  }

  html += `
    <li class="page-item ${currentPage === totalPages ? "disabled" : ""}">
      <a class="page-link" href="#" data-page="${currentPage + 1}" aria-label="Next">&raquo;</a>
    </li>
  `;

  pagEl.innerHTML = html;
}

function showEmployeesTable(list, offset = 0) {
  const tbody = getEl("empBody");

  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="11" class="text-center text-muted py-4">No employees found.</td></tr>';
    return;
  }

  const adminUser = isAdmin();
  let html = "";

  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    const safeId = escapeHtml(e.employeeId);
    const safeName = escapeHtml(e.fullName);
    const avClass = "av-" + (((offset + i) % 6) + 1);

    const actionButtons = adminUser
      ? `
        <a href="employee-details.html?id=${encodeURIComponent(e.employeeId)}" class="btn act act-view" title="View"><i class="bi bi-eye"></i></a>
        <a href="add-employee.html?id=${encodeURIComponent(e.employeeId)}" class="btn act act-edit" title="Edit"><i class="bi bi-pencil"></i></a>
        <a href="#" class="btn act act-del" title="Delete" data-id="${safeId}" data-name="${safeName}"><i class="bi bi-trash"></i></a>
      `
      : `
        <a href="employee-details.html?id=${encodeURIComponent(e.employeeId)}" class="btn act act-view" title="View"><i class="bi bi-eye"></i></a>
      `;

    html += `
      <tr>
        <td><span class="id-chip">EMP-${safeId}</span></td>
        <td>
          <div class="emp">
            <div class="avatar ${avClass}">${escapeHtml(getInitials(e.fullName))}</div>
            <b>${safeName}</b>
          </div>
        </td>
        <td>${escapeHtml(e.email || "-")}</td>
        <td>${escapeHtml(e.phone || "-")}</td>
        <td>${escapeHtml(e.gender || "-")}</td>
        <td>${escapeHtml(findDeptName(e.departmentId))}</td>
        <td>${escapeHtml(findDesigName(e.designationId))}</td>
        <td>${getTypeBadge(e.employeeType)}</td>
        <td>${formatSalary(e.salary)}</td>
        <td>${formatDate(e.dateOfJoining)}</td>
        <td class="text-nowrap">${actionButtons}</td>
      </tr>
    `;
  }
  tbody.innerHTML = html;
}

// =====================================================
// 4. VIEW SINGLE EMPLOYEE (employee-details.html)
// =====================================================
async function initDetailsPage() {
  const id = getIdFromUrl();
  if (!id) {
    showAlert("warning", "Employee ID not found.");
    return;
  }

  try {
    await loadDepartmentsAndDesignations();
    const emp = await fetchEmployeeById(id);

    getEl("profAvatar").textContent = getInitials(emp.fullName);
    getEl("profName").textContent = emp.fullName || "-";
    getEl("profDesig").textContent = findDesigName(emp.designationId);
    getEl("profBadge").innerHTML = getTypeBadge(emp.employeeType);

    if (isAdmin()) {
      getEl("profEdit").href = "add-employee.html?id=" + encodeURIComponent(emp.employeeId);
    } else {
      getEl("profEdit").style.display = "none";
    }

    getEl("dChip").textContent = "EMP-" + emp.employeeId;
    getEl("dEmpId").textContent = "EMP-" + emp.employeeId;
    getEl("dName").textContent = emp.fullName || "-";
    getEl("dEmail").textContent = emp.email || "-";
    getEl("dPhone").textContent = emp.phone || "-";
    getEl("dGender").textContent = emp.gender || "-";
    getEl("dJoined").textContent = formatDate(emp.dateOfJoining);
    getEl("dDept").textContent = findDeptName(emp.departmentId);
    getEl("dDesig").textContent = findDesigName(emp.designationId);
    getEl("dType").textContent = emp.employeeType || "-";
    getEl("dSalary").textContent = formatSalary(emp.salary);
  } catch (err) {
    showAlert("danger", "Error loading details: " + err.message);
  }
}

// =====================================================
// 5. ADD & EDIT EMPLOYEE (add-employee.html - Admin Only)
// =====================================================
async function initEmployeeForm() {
  if (!isAdmin()) return;

  const editId = getIdFromUrl();

  try {
    await loadDepartmentsAndDesignations();
    fillDropdown(getEl("dp"), departments, "departmentId", "departmentName", "Select department");
    fillDropdown(getEl("ds"), [], "designationId", "designationName", "Select designation");

    getEl("dp").addEventListener("change", function () {
      loadFormDesignations(getEl("dp").value);
    });

    getEl("empForm").addEventListener("submit", function (e) {
      e.preventDefault();
      saveEmployee(editId);
    });

    if (editId) {
      getEl("pageTitle").textContent = "Edit Employee";
      getEl("crumbCurrent").textContent = "Edit Employee";
      getEl("btnSave").innerHTML = '<i class="bi bi-check2-circle me-1"></i>Update Employee';

      const emp = await fetchEmployeeById(editId);

      getEl("fn").value = emp.fullName || "";
      getEl("em").value = emp.email || "";
      getEl("ph").value = emp.phone || "";
      getEl("dj").value = emp.dateOfJoining ? String(emp.dateOfJoining).slice(0, 10) : "";
      getEl("sa").value = emp.salary ?? "";
      getEl("et").value = emp.employeeType || "Permanent";

      if (emp.gender) {
        const genderRadio = document.querySelector(`input[name="g"][value="${CSS.escape(emp.gender)}"]`);
        if (genderRadio) {
          genderRadio.checked = true;
        }
      }

      const deptId = emp.departmentId ?? "";
      const desigId = emp.designationId ?? "";
      getEl("dp").value = String(deptId);
      await loadFormDesignations(deptId, desigId);
    }
  } catch (err) {
    showAlert("danger", "Error loading employee form: " + err.message);
  }
}

async function loadFormDesignations(deptId, selectedDesigId) {
  if (!deptId) {
    fillDropdown(getEl("ds"), [], "designationId", "designationName", "Select designation");
    return;
  }

  const res = await fetch(API + "/GetDesignationsByDeptId?deptId=" + encodeURIComponent(deptId));
  if (!res.ok) {
    fillDropdown(getEl("ds"), [], "designationId", "designationName", "Select designation");
    return;
  }

  const list = await res.json();
  fillDropdown(getEl("ds"), list, "designationId", "designationName", "Select designation");

  if (selectedDesigId !== undefined && selectedDesigId !== null && selectedDesigId !== "") {
    getEl("ds").value = String(selectedDesigId);
  }
}

function setFieldError(inputId, message) {
  const el = getEl(inputId);
  if (!el) return;
  const container = el.closest(".col-md-6, .col-md-4") || el.parentElement;
  const feedback = container ? container.querySelector(".invalid-feedback") : null;

  if (message) {
    el.classList.add("is-invalid");
    if (feedback) {
      feedback.textContent = message;
      feedback.style.display = "block";
    }
  } else {
    el.classList.remove("is-invalid");
    if (feedback) {
      feedback.textContent = "";
      feedback.style.display = "";
    }
  }
}

function isFormValid() {
  let valid = true;

  const name = getEl("fn").value.trim();
  const email = getEl("em").value.trim();
  const phone = getEl("ph").value.trim();
  const date = getEl("dj").value;
  const salary = Number(getEl("sa").value);
  const dept = getEl("dp").value;
  const desig = getEl("ds").value;

  setFieldError("fn", "");
  setFieldError("em", "");
  setFieldError("ph", "");
  setFieldError("dj", "");
  setFieldError("sa", "");
  setFieldError("dp", "");
  setFieldError("ds", "");
  ``
  if (!name) {
    setFieldError("fn", "Full name is required.");
    valid = false;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setFieldError("em", "Please enter a valid email address.");
    valid = false;
  }
  if (phone && !/^\d{10}$/.test(phone)) {
    setFieldError("ph", "Phone number must be exactly 10 digits.");
    valid = false;
  }
  if (!date) {
    setFieldError("dj", "Date of joining is required.");
    valid = false;
  }
  if (!salary || salary <= 0) {
    setFieldError("sa", "Salary must be greater than 0.");
    valid = false;
  }
  if (!dept) {
    setFieldError("dp", "Please select a department.");
    valid = false;
  }
  if (!desig) {
    setFieldError("ds", "Please select a designation.");
    valid = false;
  }

  return valid;
}

// Add (POST) / Edit (PUT)
async function saveEmployee(editId) {
  if (!isAdmin()) return;
  if (!isFormValid()) return;

  const btnSave = getEl("btnSave");
  if (btnSave) btnSave.disabled = true;

  const genderEl = document.querySelector('input[name="g"]:checked');
  const selectedGender = genderEl ? genderEl.value : "Male";
  const dateIso = new Date(getEl("dj").value + "T00:00:00").toISOString();

  const employeeData = {
    employeeId: editId ? Number(editId) : 0,
    fullName: getEl("fn").value.trim(),
    email: getEl("em").value.trim(),
    phone: getEl("ph").value.trim(),
    gender: selectedGender,
    dateOfJoining: dateIso,
    departmentId: Number(getEl("dp").value),
    designationId: Number(getEl("ds").value),
    employeeType: getEl("et").value,
    salary: Number(getEl("sa").value)
  };

  try {
    let res;
    if (editId) {
      res = await fetch(API + "/UpdateEmployee", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(employeeData)
      });

      if (!res.ok) {
        res = await fetch(API + "/UpdateEmployee", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(employeeData)
        });
      }
    } else {
      res = await fetch(API + "/CreateEmployee", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(employeeData)
      });
    }

    if (res.ok) {
      await showAlert("success", editId ? "Employee updated successfully!" : "Employee added successfully!");
      window.location.href = "employees.html";
    } else {
      const errText = await res.text();
      if (btnSave) btnSave.disabled = false;
      showAlert("danger", "Failed to save employee. " + errText);
    }
  } catch (err) {
    if (btnSave) btnSave.disabled = false;
    showAlert("danger", "Network / API error: " + err.message);
  }
}

// =====================================================
// 6. DEPARTMENTS & DESIGNATIONS PAGE (departments.html)
// =====================================================
async function initDepartmentsPage() {
  try {
    await loadDepartmentsAndDesignations();

    const empRes = await fetch(API + "/GetEmployees");
    employees = await empRes.json();

    getEl("deptCount").textContent = departments.length + " total";

    let deptHtml = "";
    for (let i = 0; i < departments.length; i++) {
      const d = departments[i];
      const staffCount = employees.filter((e) => String(e.departmentId) === String(d.departmentId)).length;

      deptHtml += `
        <tr>
          <td><span class="id-chip">${escapeHtml(d.departmentId)}</span></td>
          <td><b>${escapeHtml(d.departmentName)}</b></td>
          <td>${staffCount} employees</td>
        </tr>
      `;
    }
    getEl("deptBody").innerHTML = deptHtml;

    fillDropdown(getEl("desigFilter"), departments, "departmentId", "departmentName", "All departments");
    showDesignationsTable("");

    getEl("desigFilter").addEventListener("change", function () {
      showDesignationsTable(getEl("desigFilter").value);
    });
  } catch (err) {
    showAlert("danger", "Error loading departments: " + err.message);
  }
}

function showDesignationsTable(selectedDeptId) {
  const tbody = getEl("desigBody");
  let html = "";
  let count = 0;

  for (let i = 0; i < designations.length; i++) {
    const d = designations[i];

    if (selectedDeptId === "" || String(d.deptId) === String(selectedDeptId)) {
      count++;
      html += `
        <tr>
          <td><span class="id-chip">${escapeHtml(d.designationId)}</span></td>
          <td><b>${escapeHtml(d.designationName)}</b></td>
          <td><span class="badge-ui b-part">${escapeHtml(findDeptName(d.deptId))}</span></td>
        </tr>
      `;
    }
  }

  if (count === 0) {
    tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted py-4">No designations found.</td></tr>';
  } else {
    tbody.innerHTML = html;
  }
}

// =====================================================
// PAGE LOAD INITIALIZER
// =====================================================
document.addEventListener("DOMContentLoaded", function () {
  const page = document.body.dataset.page;

  if (!setupGlobalUI(page)) return;

  if (page === "login") {
    initLoginPage();
  } else if (page === "dashboard") {
    initDashboardPage();
  } else if (page === "employees") {
    initEmployeesPage();
  } else if (page === "details") {
    initDetailsPage();
  } else if (page === "form") {
    initEmployeeForm();
  } else if (page === "departments") {
    initDepartmentsPage();
  }
});