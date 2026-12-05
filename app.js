const API = "https://api.freeprojectapi.com/api/EmployeeApp";

// API එකෙන් එන data තියාගන්න variables
let departments = [];
let designations = [];
let employees = [];

// HTML element එකක් ID එකෙන් ගන්න පහසු function එකක්
function getEl(id) {
  return document.getElementById(id);
}

// URL එකේ ?id=5 වගේ තියෙන id එක ගන්න function එකක්
function getIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get("id");
}

// පණිවිඩයක් (alert) උඩින් පෙන්වන්න
function showAlert(type, message) {
  const oldAlert = getEl("pageAlert");
  if (oldAlert) {
    oldAlert.remove();
  }

  const main = document.querySelector("main.content");
  if (main) {
    main.insertAdjacentHTML(
      "afterbegin",
      `
      <div id="pageAlert" class="alert alert-${type} alert-dismissible" role="alert">
        ${message}
        <button type="button" class="btn-close" onclick="this.parentElement.remove()"></button>
      </div>
    `
    );
  }
}

// Date එක "12 Mar 2021" වගේ පෙන්වන්න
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

// Salary එක "LKR 50,000" වගේ පෙන්වන්න
function formatSalary(salary) {
  const num = Number(salary);
  if (isNaN(num)) return "-";
  return "LKR " + num.toLocaleString("en-US");
}

// නමේ මුල් අකුරු දෙක ගන්න ("Nimal Perera" -> "NP")
function getInitials(name) {
  if (!name) return "?";
  const parts = name.trim().split(" ");
  let letters = parts[0].charAt(0);
  if (parts.length > 1) {
    letters += parts[parts.length - 1].charAt(0);
  }
  return letters.toUpperCase();
}

// Badge එකක් හදන්න
function getTypeBadge(type) {
  let badgeClass = "b-part";
  if (type === "Permanent") badgeClass = "b-perm";
  if (type === "Contract") badgeClass = "b-contract";
  return `<span class="badge-ui ${badgeClass}">${type || "-"}</span>`;
}

// Select dropdown එකකට options දාන්න
function fillDropdown(selectEl, list, idField, nameField, defaultText) {
  let html = `<option value="">${defaultText}</option>`;
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    html += `<option value="${item[idField]}">${item[nameField]}</option>`;
  }
  selectEl.innerHTML = html;
}

// Departments සහ Designations API එකෙන් load කරන්න
async function loadDepartmentsAndDesignations() {
  const deptRes = await fetch(API + "/GetDepartments");
  departments = await deptRes.json();

  designations = [];
  for (let i = 0; i < departments.length; i++) {
    const deptId = departments[i].departmentId;
    const desigRes = await fetch(API + "/GetDesignationsByDeptId?deptId=" + deptId);
    const desigList = await desigRes.json();

    for (let j = 0; j < desigList.length; j++) {
      // මේ designation එක අයිති departmentId එකත් ළඟ තියාගන්නවා
      desigList[j].deptId = deptId;
      designations.push(desigList[j]);
    }
  }
}

// Department ID එකෙන් Department නම හොයන්න
function findDeptName(id) {
  for (let i = 0; i < departments.length; i++) {
    if (String(departments[i].departmentId) === String(id)) {
      return departments[i].departmentName;
    }
  }
  return "-";
}

// Designation ID එකෙන් Designation නම හොයන්න
function findDesigName(id) {
  for (let i = 0; i < designations.length; i++) {
    if (String(designations[i].designationId) === String(id)) {
      return designations[i].designationName;
    }
  }
  return "-";
}

// =====================================================
// 0. LOGIN PAGE (login.html)
// =====================================================
function initLoginPage() {
  const form = getEl("loginForm");
  const msgBox = getEl("loginMsg");

  form.addEventListener("submit", function (e) {
    e.preventDefault();

    const username = getEl("username").value.trim();
    const password = getEl("password").value.trim();

    if (username === "admin" && password === "1234") {
      msgBox.innerHTML = '<div class="alert alert-success py-2">Admin login successful!</div>';
      setTimeout(function () {
        window.location.href = "employees.html";
      }, 600);
    } else if (username === "employee" && password === "456") {
      msgBox.innerHTML = '<div class="alert alert-success py-2">Employee login successful!</div>';
      setTimeout(function () {
        window.location.href = "employee-details.html";
      }, 600);
    } else {
      msgBox.innerHTML = '<div class="alert alert-danger py-2">Wrong username or password!</div>';
    }
  });
}

// =====================================================
// 1. EMPLOYEES LIST & DELETE (employees.html)
// =====================================================
async function initEmployeesPage() {
  await loadDepartmentsAndDesignations();

  const empRes = await fetch(API + "/GetEmployees");
  employees = await empRes.json();

  fillDropdown(getEl("filterDept"), departments, "departmentId", "departmentName", "All departments");
  fillDropdown(getEl("filterDesig"), designations, "designationId", "designationName", "All designations");

  showEmployeesTable(employees);

  // Search / Filter කරනකොට table එක update කරන්න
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

  // Delete button click කරාම
  getEl("empBody").addEventListener("click", async function (e) {
    const delBtn = e.target.closest(".act-del");
    if (!delBtn) return;

    e.preventDefault();
    const id = delBtn.dataset.id;
    const name = delBtn.dataset.name;

    const ok = confirm("Are you sure you want to delete " + name + "?");
    if (!ok) return;

    const res = await fetch(API + "/DeleteEmployee?id=" + id, {
      method: "DELETE"
    });

    if (res.ok) {
      showAlert("success", name + " deleted successfully.");
      const updatedRes = await fetch(API + "/GetEmployees");
      employees = await updatedRes.json();
      filterEmployees();
    } else {
      showAlert("danger", "Could not delete employee.");
    }
  });
}

// තෝරපු department එකට අදාළ designations විතරක් filter dropdown එකට දාන්න
function updateDesignationsBySelectedDept() {
  const selectedDept = getEl("filterDept").value;
  if (!selectedDept) {
    fillDropdown(getEl("filterDesig"), designations, "designationId", "designationName", "All designations");
    return;
  }

  const filteredDesigs = [];
  for (let i = 0; i < designations.length; i++) {
    if (String(designations[i].deptId) === String(selectedDept)) {
      filteredDesigs.push(designations[i]);
    }
  }
  fillDropdown(getEl("filterDesig"), filteredDesigs, "designationId", "designationName", "All designations");
}

// Filters අනුව employees list එක පෙරන්න
function filterEmployees() {
  const search = getEl("searchInput").value.trim().toLowerCase();
  const dept = getEl("filterDept").value;
  const desig = getEl("filterDesig").value;
  const type = getEl("filterType").value;

  const result = [];
  for (let i = 0; i < employees.length; i++) {
    const emp = employees[i];

    const nameMatch = (emp.fullName || "").toLowerCase().includes(search);
    const emailMatch = (emp.email || "").toLowerCase().includes(search);
    const idMatch = String(emp.employeeId || "").includes(search);
    const textOk = search === "" || nameMatch || emailMatch || idMatch;

    const deptOk = dept === "" || String(emp.departmentId) === dept;
    const desigOk = desig === "" || String(emp.designationId) === desig;
    const typeOk = type === "" || type === "All types" || emp.employeeType === type;

    if (textOk && deptOk && desigOk && typeOk) {
      result.push(emp);
    }
  }

  showEmployeesTable(result);
}

// Table එකේ rows පෙන්වන්න
function showEmployeesTable(list) {
  const tbody = getEl("empBody");
  getEl("showingText").textContent = "Showing " + list.length + " employees";

  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="11" class="text-center text-muted py-4">No employees found.</td></tr>';
    return;
  }

  let html = "";
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    html += `
      <tr>
        <td><span class="id-chip">EMP-${e.employeeId}</span></td>
        <td>
          <div class="emp">
            <div class="avatar av-1">${getInitials(e.fullName)}</div>
            <b>${e.fullName}</b>
          </div>
        </td>
        <td>${e.email || "-"}</td>
        <td>${e.phone || "-"}</td>
        <td>${e.gender || "-"}</td>
        <td>${findDeptName(e.departmentId)}</td>
        <td>${findDesigName(e.designationId)}</td>
        <td>${getTypeBadge(e.employeeType)}</td>
        <td>${formatSalary(e.salary)}</td>
        <td>${formatDate(e.dateOfJoining)}</td>
        <td class="text-nowrap">
          <a href="employee-details.html?id=${e.employeeId}" class="btn act act-view" title="View"><i class="bi bi-eye"></i></a>
          <a href="add-employee.html?id=${e.employeeId}" class="btn act act-edit" title="Edit"><i class="bi bi-pencil"></i></a>
          <a href="#" class="btn act act-del" title="Delete" data-id="${e.employeeId}" data-name="${e.fullName}"><i class="bi bi-trash"></i></a>
        </td>
      </tr>
    `;
  }
  tbody.innerHTML = html;
}

// =====================================================
// 2. VIEW SINGLE EMPLOYEE (employee-details.html)
// =====================================================
async function initDetailsPage() {
  const id = getIdFromUrl();
  if (!id) {
    showAlert("warning", "Employee ID not found.");
    return;
  }

  await loadDepartmentsAndDesignations();

  const res = await fetch(API + "/" + id);
  const emp = await res.json();

  getEl("profAvatar").textContent = getInitials(emp.fullName);
  getEl("profName").textContent = emp.fullName;
  getEl("profDesig").textContent = findDesigName(emp.designationId);
  getEl("profBadge").innerHTML = getTypeBadge(emp.employeeType);
  getEl("profEdit").href = "add-employee.html?id=" + emp.employeeId;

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
}

// =====================================================
// 3. ADD & EDIT EMPLOYEE (add-employee.html)
// =====================================================
async function initEmployeeForm() {
  const editId = getIdFromUrl();

  await loadDepartmentsAndDesignations();
  fillDropdown(getEl("dp"), departments, "departmentId", "departmentName", "Select department");
  fillDropdown(getEl("ds"), [], "designationId", "designationName", "Select designation");

  // Department මාරු කරනකොට ඒකට අදාළ designations load කරන්න
  getEl("dp").addEventListener("change", function () {
    loadFormDesignations(getEl("dp").value);
  });

  // Form submit කරනකොට
  getEl("empForm").addEventListener("submit", function (e) {
    e.preventDefault();
    saveEmployee(editId);
  });

  // Edit mode නම් employee ගේ දත්ත form එකට පුරවන්න
  if (editId) {
    getEl("pageTitle").textContent = "Edit Employee";
    getEl("crumbCurrent").textContent = "Edit Employee";
    getEl("btnSave").innerHTML = '<i class="bi bi-check2-circle me-1"></i>Update Employee';

    const res = await fetch(API + "/" + editId);
    const emp = await res.json();

    getEl("fn").value = emp.fullName || "";
    getEl("em").value = emp.email || "";
    getEl("ph").value = emp.phone || "";
    getEl("dj").value = emp.dateOfJoining ? emp.dateOfJoining.slice(0, 10) : "";
    getEl("sa").value = emp.salary || "";
    getEl("et").value = emp.employeeType || "Permanent";

    const genderRadio = document.querySelector(`input[name="g"][value="${emp.gender}"]`);
    if (genderRadio) {
      genderRadio.checked = true;
    }

    getEl("dp").value = emp.departmentId;
    await loadFormDesignations(emp.departmentId, emp.designationId);
  }
}

async function loadFormDesignations(deptId, selectedDesigId) {
  if (!deptId) {
    fillDropdown(getEl("ds"), [], "designationId", "designationName", "Select designation");
    return;
  }

  const res = await fetch(API + "/GetDesignationsByDeptId?deptId=" + deptId);
  const list = await res.json();
  fillDropdown(getEl("ds"), list, "designationId", "designationName", "Select designation");

  if (selectedDesigId) {
    getEl("ds").value = selectedDesigId;
  }
}

// Form එකේ අනිවාර්ය fields හිස්ද කියලා බලන්න
function isFormValid() {
  const name = getEl("fn").value.trim();
  const email = getEl("em").value.trim();
  const phone = getEl("ph").value.trim();
  const date = getEl("dj").value;
  const salary = Number(getEl("sa").value);
  const dept = getEl("dp").value;
  const desig = getEl("ds").value;

  if (!name) {
    showAlert("danger", "Full name is required.");
    return false;
  }
  if (!email) {
    showAlert("danger", "Email is required.");
    return false;
  }
  if (phone && !/^\d{10}$/.test(phone)) {
    showAlert("danger", "Phone must be 10 digits.");
    return false;
  }
  if (!date) {
    showAlert("danger", "Date of joining is required.");
    return false;
  }
  if (!salary || salary <= 0) {
    showAlert("danger", "Salary must be greater than 0.");
    return false;
  }
  if (!dept) {
    showAlert("danger", "Please select a department.");
    return false;
  }
  if (!desig) {
    showAlert("danger", "Please select a designation.");
    return false;
  }
  return true;
}

// Add (POST) හෝ Edit (PUT) කරන්න
async function saveEmployee(editId) {
  if (!isFormValid()) return;

  const selectedGender = document.querySelector('input[name="g"]:checked').value;

  const employeeData = {
    employeeId: editId ? Number(editId) : 0,
    fullName: getEl("fn").value.trim(),
    email: getEl("em").value.trim(),
    phone: getEl("ph").value.trim(),
    gender: selectedGender,
    dateOfJoining: new Date(getEl("dj").value).toISOString(),
    departmentId: Number(getEl("dp").value),
    designationId: Number(getEl("ds").value),
    employeeType: getEl("et").value,
    salary: Number(getEl("sa").value)
  };

  let url = API + "/CreateEmployee";
  let method = "POST";

  if (editId) {
    url = API + "/UpdateEmployee";
    method = "PUT";
  }

  const res = await fetch(url, {
    method: method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(employeeData)
  });

  if (res.ok) {
    showAlert("success", editId ? "Employee updated!" : "Employee added!");
    setTimeout(function () {
      window.location.href = "employees.html";
    }, 1000);
  } else {
    showAlert("danger", "Failed to save employee.");
  }
}

// =====================================================
// PAGE එක LOAD වෙනකොට අදාළ FUNCTION එක RUN කරන්න
// =====================================================
document.addEventListener("DOMContentLoaded", function () {
  const page = document.body.dataset.page;

  if (page === "login") {
    initLoginPage();
  } else if (page === "employees") {
    initEmployeesPage();
  } else if (page === "details") {
    initDetailsPage();
  } else if (page === "form") {
    initEmployeeForm();
  }
});