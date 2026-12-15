"use client";

import {
  Suspense,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  useRouter,
  useSearchParams,
} from "next/navigation";

import {
  CalendarDays,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";

import {
  createAdminExam,
  deleteAdminExam,
  getAdminExams,
  updateAdminExam,
  updateAdminExamResultsPublishStatus,
  updateAdminExamStatus,
} from "@/lib/admin-exams";



// ======================================================
// CONSTANTS
// ======================================================

const EMPTY_FORM = {
  name: "",
  academic_year: "2026-2027",
  start_date: "",
  end_date: "",
  is_active: true,
};

const DEFAULT_PAGE_SIZE = 20;


// ======================================================
// COMPONENT
// ======================================================

export default function AdminExamsPage() {
  return (
    <Suspense fallback={null}>
      <AdminExamsContent />
    </Suspense>
  );
}

function AdminExamsContent() {
  const router = useRouter();

  // "/admin/exams?create=1" (dashboard quick action) opens the create dialog.
  const createRequested =
    useSearchParams().get(
      "create"
    ) === "1";

  const [
    exams,
    setExams,
  ] = useState([]);

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    saving,
    setSaving,
  ] = useState(false);

  const [
    actionLoadingId,
    setActionLoadingId,
  ] = useState(null);

  const [
    error,
    setError,
  ] = useState("");

  const [
    success,
    setSuccess,
  ] = useState("");

  const [
    search,
    setSearch,
  ] = useState("");

  const [
    yearFilter,
    setYearFilter,
  ] = useState("");

  const [
    statusFilter,
    setStatusFilter,
  ] = useState("");

  const [
    modalOpen,
    setModalOpen,
  ] = useState(createRequested);

  // Clear the request so a refresh does not reopen the dialog.
  useEffect(() => {
    if (createRequested) {
      router.replace(
        "/admin/exams",
        { scroll: false }
      );
    }
  }, [createRequested, router]);

  const [
    editingExam,
    setEditingExam,
  ] = useState(null);

  const [
    form,
    setForm,
  ] = useState({
    ...EMPTY_FORM,
  });

  const [
    page,
    setPage,
  ] = useState(1);

  const [
    pageSize,
    setPageSize,
  ] = useState(
    DEFAULT_PAGE_SIZE
  );

  const [
    total,
    setTotal,
  ] = useState(0);

  const [
    totalPages,
    setTotalPages,
  ] = useState(0);

  const [
    hasNext,
    setHasNext,
  ] = useState(false);

  const [
    hasPrevious,
    setHasPrevious,
  ] = useState(false);


  // ======================================================
  // BUILD FILTERS
  // ======================================================

  const buildFilters = (
    selectedPage = page
  ) => {
    const filters = {
      page: selectedPage,
      page_size: pageSize,
    };

    if (search.trim()) {
      filters.search =
        search.trim();
    }

    if (yearFilter) {
      filters.academic_year =
        yearFilter;
    }

    if (
      statusFilter !== ""
    ) {
      filters.is_active =
        statusFilter ===
        "active";
    }

    return filters;
  };


  // ======================================================
  // NORMALIZE RESPONSE
  // ======================================================

  const applyExamResponse = (
    data
  ) => {
    if (
      Array.isArray(data)
    ) {
      setExams(data);

      setTotal(
        data.length
      );

      setTotalPages(
        data.length > 0
          ? 1
          : 0
      );

      setHasNext(false);
      setHasPrevious(false);

      return;
    }

    const rows =
      Array.isArray(
        data?.data
      )
        ? data.data
        : Array.isArray(
            data?.items
          )
        ? data.items
        : Array.isArray(
            data?.exams
          )
        ? data.exams
        : [];

    setExams(rows);

    setTotal(
      Number(
        data?.total ?? rows.length
      )
    );

    setTotalPages(
      Number(
        data?.total_pages ?? 0
      )
    );

    setHasNext(
      Boolean(
        data?.has_next
      )
    );

    setHasPrevious(
      Boolean(
        data?.has_previous
      )
    );
  };


  // ======================================================
  // LOAD EXAMS
  // ======================================================

  const loadExams =
    async (
      selectedPage = page
    ) => {
      try {
        setLoading(true);
        setError("");

        const filters =
          buildFilters(
            selectedPage
          );

        const data =
          await getAdminExams(
            filters
          );

        applyExamResponse(
          data
        );
      } catch (err) {
        console.error(
          "Exam loading error:",
          err
        );

        setError(
          err?.message ||
            "Unable to load exams."
        );

        setExams([]);
        setTotal(0);
        setTotalPages(0);
        setHasNext(false);
        setHasPrevious(false);
      } finally {
        setLoading(false);
      }
    };


  // ======================================================
  // LOAD ON FILTER CHANGE
  // ======================================================

  useEffect(() => {
    let cancelled = false;

    const timer =
      setTimeout(
        async () => {
          try {
            setLoading(true);
            setError("");

            const filters = {
              page,
              page_size:
                pageSize,
            };

            if (
              search.trim()
            ) {
              filters.search =
                search.trim();
            }

            if (
              yearFilter
            ) {
              filters.academic_year =
                yearFilter;
            }

            if (
              statusFilter !==
              ""
            ) {
              filters.is_active =
                statusFilter ===
                "active";
            }

            const data =
              await getAdminExams(
                filters
              );

            if (
              cancelled
            ) {
              return;
            }

            applyExamResponse(
              data
            );
          } catch (err) {
            console.error(
              "Exam loading error:",
              err
            );

            if (
              !cancelled
            ) {
              setError(
                err?.message ||
                  "Unable to load exams."
              );

              setExams([]);
              setTotal(0);
              setTotalPages(0);
              setHasNext(false);
              setHasPrevious(false);
            }
          } finally {
            if (
              !cancelled
            ) {
              setLoading(false);
            }
          }
        },
        300
      );

    return () => {
      cancelled = true;

      clearTimeout(
        timer
      );
    };
  }, [
    search,
    yearFilter,
    statusFilter,
    page,
    pageSize,
  ]);


  // ======================================================
  // RESET PAGE ON FILTER CHANGE
  // ======================================================

  const handleSearchChange = (
    event
  ) => {
    setSearch(
      event.target.value
    );

    setPage(1);
  };

  const handleYearChange = (
    event
  ) => {
    setYearFilter(
      event.target.value
    );

    setPage(1);
  };

  const handleStatusFilterChange = (
    event
  ) => {
    setStatusFilter(
      event.target.value
    );

    setPage(1);
  };

  const handlePageSizeChange = (
    event
  ) => {
    setPageSize(
      Number(
        event.target.value
      )
    );

    setPage(1);
  };


  // ======================================================
  // ACADEMIC YEAR OPTIONS
  // ======================================================

  const academicYears =
    useMemo(() => {
      const values =
        exams
          .map(
            (item) =>
              item.academic_year
          )
          .filter(Boolean);

      const uniqueYears = [
        ...new Set(values),
      ];

      if (
        !uniqueYears.includes(
          "2026-2027"
        )
      ) {
        uniqueYears.push(
          "2026-2027"
        );
      }

      return uniqueYears.sort();
    }, [exams]);


  // ======================================================
  // INPUT CHANGE
  // ======================================================

  const handleChange = (
    event
  ) => {
    const {
      name,
      value,
      type,
      checked,
    } = event.target;

    setForm(
      (previous) => ({
        ...previous,

        [name]:
          type ===
          "checkbox"
            ? checked
            : value,
      })
    );
  };


  // ======================================================
  // OPEN ADD MODAL
  // ======================================================

  const openAddModal = () => {
    setEditingExam(null);

    setForm({
      ...EMPTY_FORM,
    });

    setError("");
    setSuccess("");

    setModalOpen(true);
  };


  // ======================================================
  // OPEN EDIT MODAL
  // ======================================================

  const openEditModal = (
    exam
  ) => {
    setEditingExam(exam);

    setForm({
      name:
        exam?.name || "",

      academic_year:
        exam?.academic_year ||
        "2026-2027",

      start_date:
        exam?.start_date || "",

      end_date:
        exam?.end_date || "",

      is_active:
        Boolean(
          exam?.is_active
        ),
    });

    setError("");
    setSuccess("");

    setModalOpen(true);
  };


  // ======================================================
  // CLOSE MODAL
  // ======================================================

  const closeModal = () => {
    if (saving) {
      return;
    }

    setModalOpen(false);

    setEditingExam(null);

    setError("");

    setForm({
      ...EMPTY_FORM,
    });
  };


  // ======================================================
  // SUBMIT
  // ======================================================

  const handleSubmit =
    async (event) => {
      event.preventDefault();

      setError("");
      setSuccess("");

      if (
        !form.name.trim()
      ) {
        setError(
          "Exam name is required."
        );

        return;
      }

      if (
        !form.academic_year.trim()
      ) {
        setError(
          "Academic year is required."
        );

        return;
      }

      if (
        form.start_date &&
        form.end_date &&
        form.end_date <
          form.start_date
      ) {
        setError(
          "End date cannot be before start date."
        );

        return;
      }

      const payload = {
        name:
          form.name.trim(),

        academic_year:
          form.academic_year.trim(),

        start_date:
          form.start_date ||
          null,

        end_date:
          form.end_date ||
          null,

        is_active:
          form.is_active,
      };

      try {
        setSaving(true);

        if (
          editingExam
        ) {
          await updateAdminExam(
            editingExam.id,
            payload
          );

          setSuccess(
            "Exam updated successfully."
          );
        } else {
          await createAdminExam(
            payload
          );

          setSuccess(
            "Exam created successfully."
          );
        }

        setModalOpen(false);

        setEditingExam(
          null
        );

        setForm({
          ...EMPTY_FORM,
        });

        setPage(1);

        await loadExams(1);
      } catch (err) {
        console.error(
          "Exam save error:",
          err
        );

        setError(
          err?.message ||
            "Unable to save exam."
        );
      } finally {
        setSaving(false);
      }
    };


  // ======================================================
  // ACTIVE / INACTIVE
  // ======================================================

  const handleStatusChange =
    async (exam) => {
      const nextStatus =
        !exam.is_active;

      const confirmed =
        window.confirm(
          nextStatus
            ? `Activate "${exam.name}"?`
            : `Deactivate "${exam.name}"?`
        );

      if (!confirmed) {
        return;
      }

      try {
        setActionLoadingId(
          `status-${exam.id}`
        );

        setError("");
        setSuccess("");

        await updateAdminExamStatus(
          exam.id,
          nextStatus
        );

        setSuccess(
          nextStatus
            ? "Exam activated successfully."
            : "Exam deactivated successfully."
        );

        await loadExams(
          page
        );
      } catch (err) {
        console.error(
          "Exam status error:",
          err
        );

        setError(
          err?.message ||
            "Unable to update exam status."
        );
      } finally {
        setActionLoadingId(
          null
        );
      }
    };


  // ======================================================
  // PUBLISH / UNPUBLISH RESULTS
  // ======================================================

  const handlePublishChange =
    async (exam) => {
      const nextPublished =
        !Boolean(
          exam.results_published
        );

      if (
        nextPublished &&
        !exam.is_active
      ) {
        setError(
          "Inactive exam results cannot be published."
        );

        return;
      }

      const confirmed =
        window.confirm(
          nextPublished
            ? `Publish results for "${exam.name}"?\n\nParents will be able to view the results after publishing.`
            : `Unpublish results for "${exam.name}"?\n\nParents will no longer be able to view this exam result.`
        );

      if (!confirmed) {
        return;
      }

      try {
        setActionLoadingId(
          `publish-${exam.id}`
        );

        setError("");
        setSuccess("");

        await updateAdminExamResultsPublishStatus(
          exam.id,
          nextPublished
        );

        setSuccess(
          nextPublished
            ? `"${exam.name}" results published successfully.`
            : `"${exam.name}" results unpublished successfully.`
        );

        await loadExams(
          page
        );
      } catch (err) {
        console.error(
          "Exam publish error:",
          err
        );

        setError(
          err?.message ||
            (
              nextPublished
                ? "Unable to publish exam results."
                : "Unable to unpublish exam results."
            )
        );
      } finally {
        setActionLoadingId(
          null
        );
      }
    };


  // ======================================================
  // DELETE
  // ======================================================

  const handleDelete =
    async (exam) => {
      const confirmed =
        window.confirm(
          `Are you sure you want to delete "${exam.name}"?`
        );

      if (!confirmed) {
        return;
      }

      try {
        setActionLoadingId(
          `delete-${exam.id}`
        );

        setError("");
        setSuccess("");

        await deleteAdminExam(
          exam.id
        );

        setSuccess(
          "Exam deleted successfully."
        );

        if (
          exams.length === 1 &&
          page > 1
        ) {
          setPage(
            page - 1
          );
        } else {
          await loadExams(
            page
          );
        }
      } catch (err) {
        console.error(
          "Exam delete error:",
          err
        );

        setError(
          err?.message ||
            "Unable to delete exam."
        );
      } finally {
        setActionLoadingId(
          null
        );
      }
    };


  // ======================================================
  // DATE FORMAT
  // ======================================================

  const formatDate = (
    value
  ) => {
    if (!value) {
      return "-";
    }

    return new Date(
      `${value}T00:00:00`
    ).toLocaleDateString(
      "en-IN",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    );
  };


  // ======================================================
  // PAGE RANGE
  // ======================================================

  const pageStart =
    total === 0
      ? 0
      : (
          (page - 1) *
            pageSize
        ) + 1;

  const pageEnd =
    Math.min(
      page * pageSize,
      total
    );


  // ======================================================
  // RENDER
  // ======================================================

  return (
    <>
      <div className="mx-auto max-w-[1500px]">

        {/* HEADER */}

        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">

          <div>
            <h1 className="text-2xl font-bold text-[#0B3A67] md:text-3xl">
              Exams
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Create examinations,
              manage exam status and
              control when results are
              visible to parents.
            </p>
          </div>

          <button
            type="button"
            onClick={
              openAddModal
            }
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0075FF] px-5 text-sm font-semibold text-white transition hover:bg-[#0066de]"
          >
            <Plus
              size={18}
            />

            Add Exam
          </button>
        </div>


        {/* SUCCESS */}

        {success && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
            {success}
          </div>
        )}


        {/* ERROR */}

        {error &&
          !modalOpen && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {error}
            </div>
          )}


        {/* FILTERS */}

        <div className="mb-5 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">

          <div className="grid gap-3 lg:grid-cols-[2fr_1fr_1fr]">

            {/* SEARCH */}

            <div className="relative">

              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="text"
                value={search}
                onChange={
                  handleSearchChange
                }
                placeholder="Search exams..."
                className="h-11 w-full rounded-xl border border-gray-200 bg-white pl-10 pr-4 text-sm outline-none transition focus:border-[#0075FF]"
              />

            </div>


            {/* YEAR */}

            <select
              value={
                yearFilter
              }
              onChange={
                handleYearChange
              }
              className="h-11 rounded-xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-[#0075FF]"
            >
              <option value="">
                All Academic Years
              </option>

              {academicYears.map(
                (year) => (
                  <option
                    key={year}
                    value={year}
                  >
                    {year}
                  </option>
                )
              )}
            </select>


            {/* STATUS */}

            <select
              value={
                statusFilter
              }
              onChange={
                handleStatusFilterChange
              }
              className="h-11 rounded-xl border border-gray-200 bg-white px-4 text-sm outline-none focus:border-[#0075FF]"
            >
              <option value="">
                All Status
              </option>

              <option value="active">
                Active
              </option>

              <option value="inactive">
                Inactive
              </option>
            </select>

          </div>
        </div>


        {/* TABLE */}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

          {loading ? (

            <div className="flex min-h-[320px] flex-col items-center justify-center gap-3">

              <div className="h-9 w-9 animate-spin rounded-full border-4 border-slate-200 border-t-[#0075FF]" />

              <p className="text-sm text-slate-500">
                Loading exams...
              </p>

            </div>

          ) : exams.length === 0 ? (

            <div className="flex min-h-[350px] flex-col items-center justify-center p-8 text-center">

              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-[#0075FF]">

                <CalendarDays
                  size={26}
                />

              </div>

              <h3 className="text-base font-bold text-[#0B3A67]">
                No exams found
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                No exams match your
                current filters.
              </p>

              <button
                type="button"
                onClick={
                  openAddModal
                }
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#0075FF] px-4 py-2.5 text-sm font-semibold text-white"
              >
                <Plus
                  size={17}
                />

                Add Exam
              </button>

            </div>

          ) : (

            <>
              <div className="overflow-x-auto">

                <table className="w-full min-w-[1200px]">

                  <thead>

                    <tr className="border-b border-slate-200 bg-slate-50">

                      <th className="px-5 py-4 text-left text-xs font-bold uppercase text-slate-500">
                        Exam
                      </th>

                      <th className="px-5 py-4 text-left text-xs font-bold uppercase text-slate-500">
                        Academic Year
                      </th>

                      <th className="px-5 py-4 text-left text-xs font-bold uppercase text-slate-500">
                        Start Date
                      </th>

                      <th className="px-5 py-4 text-left text-xs font-bold uppercase text-slate-500">
                        End Date
                      </th>

                      <th className="px-5 py-4 text-left text-xs font-bold uppercase text-slate-500">
                        Status
                      </th>

                      <th className="px-5 py-4 text-left text-xs font-bold uppercase text-slate-500">
                        Results
                      </th>

                      <th className="px-5 py-4 text-right text-xs font-bold uppercase text-slate-500">
                        Actions
                      </th>

                    </tr>

                  </thead>


                  <tbody>

                    {exams.map(
                      (exam) => {

                        const statusBusy =
                          actionLoadingId ===
                          `status-${exam.id}`;

                        const publishBusy =
                          actionLoadingId ===
                          `publish-${exam.id}`;

                        const deleteBusy =
                          actionLoadingId ===
                          `delete-${exam.id}`;

                        return (
                          <tr
                            key={
                              exam.id
                            }
                            className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                          >

                            {/* EXAM */}

                            <td className="px-5 py-4">

                              <div className="flex items-center gap-3">

                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#0075FF]">

                                  <CalendarDays
                                    size={19}
                                  />

                                </div>

                                <div className="min-w-0">

                                  <p className="max-w-[280px] truncate text-sm font-semibold text-[#0B3A67]">
                                    {exam.name}
                                  </p>

                                  <p className="mt-1 text-xs text-slate-500">
                                    Exam ID: {exam.id}
                                  </p>

                                </div>

                              </div>

                            </td>


                            {/* YEAR */}

                            <td className="px-5 py-4">

                              <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700">
                                {
                                  exam.academic_year
                                }
                              </span>

                            </td>


                            {/* START */}

                            <td className="px-5 py-4 text-sm text-slate-600">

                              {formatDate(
                                exam.start_date
                              )}

                            </td>


                            {/* END */}

                            <td className="px-5 py-4 text-sm text-slate-600">

                              {formatDate(
                                exam.end_date
                              )}

                            </td>


                            {/* ACTIVE STATUS */}

                            <td className="px-5 py-4">

                              <button
                                type="button"
                                disabled={
                                  statusBusy
                                }
                                onClick={() =>
                                  handleStatusChange(
                                    exam
                                  )
                                }
                                className={`rounded-full px-3 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                  exam.is_active
                                    ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                    : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                                }`}
                              >

                                {statusBusy
                                  ? "Updating..."
                                  : exam.is_active
                                  ? "Active"
                                  : "Inactive"}

                              </button>

                            </td>


                            {/* RESULTS */}

                            <td className="px-5 py-4">

                              <div className="flex min-w-[170px] flex-col items-start gap-2">

                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
                                    exam.results_published
                                      ? "bg-blue-50 text-blue-700"
                                      : "bg-amber-50 text-amber-700"
                                  }`}
                                >

                                  {exam.results_published ? (
                                    <Eye
                                      size={14}
                                    />
                                  ) : (
                                    <EyeOff
                                      size={14}
                                    />
                                  )}

                                  {exam.results_published
                                    ? "Published"
                                    : "Unpublished"}

                                </span>

                                <button
                                  type="button"
                                  disabled={
                                    publishBusy ||
                                    (
                                      !exam.results_published &&
                                      !exam.is_active
                                    )
                                  }
                                  onClick={() =>
                                    handlePublishChange(
                                      exam
                                    )
                                  }
                                  className={`text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                    exam.results_published
                                      ? "text-red-600 hover:text-red-700"
                                      : "text-[#0075FF] hover:text-[#0066de]"
                                  }`}
                                >

                                  {publishBusy
                                    ? "Updating..."
                                    : exam.results_published
                                    ? "Unpublish Results"
                                    : "Publish Results"}

                                </button>

                              </div>

                            </td>


                            {/* ACTIONS */}

                            <td className="px-5 py-4">

                              <div className="flex justify-end gap-2">

                                {/* EDIT */}

                                <button
                                  type="button"
                                  onClick={() =>
                                    openEditModal(
                                      exam
                                    )
                                  }
                                  title="Edit"
                                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-[#0075FF]"
                                >
                                  <Pencil
                                    size={16}
                                  />
                                </button>


                                {/* DELETE */}

                                <button
                                  type="button"
                                  disabled={
                                    deleteBusy
                                  }
                                  onClick={() =>
                                    handleDelete(
                                      exam
                                    )
                                  }
                                  title="Delete"
                                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  {deleteBusy ? (
                                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-red-500" />
                                  ) : (
                                    <Trash2
                                      size={16}
                                    />
                                  )}
                                </button>

                              </div>

                            </td>

                          </tr>
                        );
                      }
                    )}

                  </tbody>

                </table>

              </div>


              {/* PAGINATION */}

              <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">

                <div className="text-sm text-slate-500">

                  Showing{" "}

                  <span className="font-semibold text-slate-700">
                    {pageStart}
                  </span>

                  {" - "}

                  <span className="font-semibold text-slate-700">
                    {pageEnd}
                  </span>

                  {" of "}

                  <span className="font-semibold text-slate-700">
                    {total}
                  </span>

                  {" exams"}

                </div>


                <div className="flex flex-wrap items-center gap-2">

                  <select
                    value={
                      pageSize
                    }
                    onChange={
                      handlePageSizeChange
                    }
                    className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-[#0075FF]"
                  >
                    <option value="10">
                      10 / page
                    </option>

                    <option value="20">
                      20 / page
                    </option>

                    <option value="50">
                      50 / page
                    </option>

                    <option value="100">
                      100 / page
                    </option>
                  </select>


                  <button
                    type="button"
                    disabled={
                      !hasPrevious ||
                      loading
                    }
                    onClick={() =>
                      setPage(
                        (previous) =>
                          Math.max(
                            previous - 1,
                            1
                          )
                      )
                    }
                    className="h-9 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Previous
                  </button>


                  <span className="min-w-[90px] text-center text-sm font-semibold text-slate-700">
                    Page {page}
                    {totalPages > 0
                      ? ` of ${totalPages}`
                      : ""}
                  </span>


                  <button
                    type="button"
                    disabled={
                      !hasNext ||
                      loading
                    }
                    onClick={() =>
                      setPage(
                        (previous) =>
                          previous + 1
                      )
                    }
                    className="h-9 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                  </button>

                </div>

              </div>
            </>

          )}

        </div>

      </div>


      {/* ADD / EDIT MODAL */}

      {modalOpen && (

        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4">

          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">

            {/* MODAL HEADER */}

            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 md:px-6">

              <div>

                <h2 className="text-lg font-bold text-[#0B3A67]">

                  {editingExam
                    ? "Edit Exam"
                    : "Add New Exam"}

                </h2>

                <p className="mt-1 text-xs text-slate-500">

                  {editingExam
                    ? "Update the examination details."
                    : "Create a new school examination."}

                </p>

              </div>


              <button
                type="button"
                onClick={
                  closeModal
                }
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500 transition hover:bg-slate-200"
              >
                <X
                  size={18}
                />
              </button>

            </div>


            {/* FORM */}

            <form
              onSubmit={
                handleSubmit
              }
              className="p-5 md:p-6"
            >

              {error && (
                <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}


              <div className="grid gap-5 md:grid-cols-2">

                {/* EXAM NAME */}

                <div className="md:col-span-2">

                  <label className="mb-2 block text-sm font-semibold text-slate-700">

                    Exam Name

                    <span className="text-red-500">
                      *
                    </span>

                  </label>

                  <input
                    type="text"
                    name="name"
                    value={
                      form.name
                    }
                    onChange={
                      handleChange
                    }
                    placeholder="Quarterly Examination"
                    className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none transition focus:border-[#0075FF] focus:ring-2 focus:ring-blue-100"
                  />

                </div>


                {/* ACADEMIC YEAR */}

                <div className="md:col-span-2">

                  <label className="mb-2 block text-sm font-semibold text-slate-700">

                    Academic Year

                    <span className="text-red-500">
                      *
                    </span>

                  </label>

                  <input
                    type="text"
                    name="academic_year"
                    value={
                      form.academic_year
                    }
                    onChange={
                      handleChange
                    }
                    placeholder="2026-2027"
                    className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none transition focus:border-[#0075FF] focus:ring-2 focus:ring-blue-100"
                  />

                </div>


                {/* START DATE */}

                <div>

                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Start Date
                  </label>

                  <input
                    type="date"
                    name="start_date"
                    value={
                      form.start_date
                    }
                    onChange={
                      handleChange
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-[#0075FF]"
                  />

                </div>


                {/* END DATE */}

                <div>

                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    End Date
                  </label>

                  <input
                    type="date"
                    name="end_date"
                    value={
                      form.end_date
                    }
                    min={
                      form.start_date ||
                      undefined
                    }
                    onChange={
                      handleChange
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-[#0075FF]"
                  />

                </div>


                {/* ACTIVE */}

                <div className="md:col-span-2">

                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-4">

                    <div>

                      <p className="text-sm font-semibold text-slate-800">
                        Active Exam
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        Active exams are
                        available for exam
                        schedules and results.
                      </p>

                    </div>

                    <input
                      type="checkbox"
                      name="is_active"
                      checked={
                        form.is_active
                      }
                      onChange={
                        handleChange
                      }
                      className="h-5 w-5 accent-[#0075FF]"
                    />

                  </label>

                </div>

              </div>


              {/* BUTTONS */}

              <div className="mt-7 flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">

                <button
                  type="button"
                  disabled={
                    saving
                  }
                  onClick={
                    closeModal
                  }
                  className="h-11 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>


                <button
                  type="submit"
                  disabled={
                    saving
                  }
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0075FF] px-5 text-sm font-semibold text-white transition hover:bg-[#0066de] disabled:cursor-not-allowed disabled:opacity-50"
                >

                  {saving ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />

                      Saving...
                    </>
                  ) : (
                    <>
                      {editingExam ? (
                        <Pencil
                          size={17}
                        />
                      ) : (
                        <Plus
                          size={17}
                        />
                      )}

                      {editingExam
                        ? "Update Exam"
                        : "Save Exam"}
                    </>
                  )}

                </button>

              </div>

            </form>

          </div>

        </div>

      )}

    </>
  );
}