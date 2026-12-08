import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { adminApi, adminConsoleApi } from '../../../api/endpoints.js';
import DataTable from '../../../components/ui/DataTable.jsx';
import Drawer from '../../../components/ui/Drawer.jsx';
import Button from '../../../components/ui/Button.jsx';
import Input from '../../../components/ui/Input.jsx';
import { Section } from '../../../components/ui/Section.jsx';
import { FormSection } from '../../../components/ui/FormSection.jsx';
import { toast } from '../../../components/ui/Toast.jsx';

export function AdminDepartmentsSection() {
  const qc = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [deanId, setDeanId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [typedConfirm, setTypedConfirm] = useState('');

  const { data: depts = [], isLoading } = useQuery({
    queryKey: ['admin-departments'],
    queryFn: () => adminConsoleApi.getDepartments().then((r) => r.data),
  });

  const { data: usersPage = { items: [] } } = useQuery({
    queryKey: ['admin-dean-candidates'],
    queryFn: () => adminConsoleApi.getUsersPaged({ page: 1, page_size: 100, role: 'coordinator' }).then((r) => r.data),
  });

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = { name, code, dean_user_id: deanId ? Number(deanId) : null };
      return editing ? adminConsoleApi.updateDepartment(editing.id, payload) : adminConsoleApi.createDepartment(payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-departments'] });
      setDrawerOpen(false);
      toast.success(editing ? 'Department updated.' : 'Department created.');
    },
    onError: (err) => toast.error(err?.response?.data?.detail || 'Could not save department.'),
  });

  const delMut = useMutation({
    mutationFn: (id) => adminConsoleApi.deleteDepartment(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-departments'] });
      setDeleteTarget(null);
      setTypedConfirm('');
      toast.success('Department deleted.');
    },
    onError: (err) => toast.error(err?.response?.data?.detail || 'Cannot delete non-empty department.'),
  });

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => { setEditing(null); setName(''); setCode(''); setDeanId(''); setDrawerOpen(true); }}>
          New Department
        </Button>
      </div>

      {deleteTarget && (
        <div role="alertdialog" style={{ padding: 14, marginBottom: 14, background: 'var(--crit-bg)', border: '1px solid var(--crit-fg)', borderRadius: 'var(--radius-input)', fontSize: 13 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Delete department {deleteTarget.name}?</div>
          <div style={{ marginBottom: 8 }}>Type <strong>{deleteTarget.name}</strong> to confirm:</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={typedConfirm} onChange={(e) => setTypedConfirm(e.target.value)} style={ctrlStyle()} />
            <Button size="sm" variant="secondary" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button size="sm" variant="danger" disabled={typedConfirm.trim() !== deleteTarget.name} onClick={() => delMut.mutate(deleteTarget.id)}>
              Confirm Delete
            </Button>
          </div>
        </div>
      )}

      <DataTable
        loading={isLoading}
        rows={depts}
        columns={[
          { key: 'code', label: 'Code' },
          { key: 'name', label: 'Department' },
          { key: 'dean', label: 'Dean', render: (v) => (v ? v.name : 'Unassigned') },
          { key: 'student_count', label: 'Students', align: 'right' },
          { key: 'faculty_count', label: 'Faculty', align: 'right' },
          { key: 'course_count', label: 'Courses', align: 'right' },
          {
            key: 'actions',
            label: '',
            align: 'right',
            render: (_, row) => (
              <div style={{ display: 'inline-flex', gap: 6 }}>
                <Button size="sm" variant="text" onClick={() => { setEditing(row); setName(row.name); setCode(row.code); setDeanId(row.dean?.id ? String(row.dean.id) : ''); setDrawerOpen(true); }}>Edit</Button>
                <Button size="sm" variant="text" onClick={() => { setDeleteTarget(row); setTypedConfirm(''); }}>Delete</Button>
              </div>
            ),
          },
        ]}
      />

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title={editing ? `Edit ${editing.code}` : 'New Department'} width={420}>
        <FormSection divider={false}>
          <Input id="dept-code" label="Unique Code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. CSE" />
          <Input id="dept-name" label="Department Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Computer Science & Engineering" />
          <div>
            <label htmlFor="dept-dean" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Dean</label>
            <select id="dept-dean" value={deanId} onChange={(e) => setDeanId(e.target.value)} style={ctrlStyle({ width: '100%' })}>
              <option value="">Unassigned</option>
              {usersPage.items.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
            </select>
          </div>
          <Button variant="primary" loading={saveMut.isPending} onClick={() => saveMut.mutate()}>Save</Button>
        </FormSection>
      </Drawer>
    </div>
  );
}

export function AdminCoursesSection({ departments = [] }) {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [deptId, setDeptId] = useState('');
  const [semId, setSemId] = useState('1');
  const [totalClasses, setTotalClasses] = useState('45');
  const [sectionsStr, setSectionsStr] = useState('A, B');

  const { data: meta = { semesters: [] } } = useQuery({
    queryKey: ['admin-meta'],
    queryFn: () => adminApi.getMeta().then((r) => r.data),
  });

  const { data: coursesPage = { items: [], total: 0 }, isLoading } = useQuery({
    queryKey: ['admin-courses-paged', page, q],
    queryFn: () => adminConsoleApi.getCoursesPaged({ page, page_size: 15, ...(q.trim() ? { q: q.trim() } : {}) }).then((r) => r.data),
  });

  const saveMut = useMutation({
    mutationFn: () => {
      const secs = sectionsStr.split(',').map((s) => s.trim()).filter(Boolean);
      if (editing) {
        return adminConsoleApi.updateCourse(editing.id, {
          code, name, department_id: Number(deptId), semester_id: Number(semId), total_classes: Number(totalClasses), sections: secs,
        });
      }
      return adminApi.createCourse({ code, name, department_id: Number(deptId), semester_id: Number(semId), total_classes: Number(totalClasses) });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-courses-paged'] });
      setDrawerOpen(false);
      toast.success(editing ? 'Course updated.' : 'Course created.');
    },
    onError: (err) => toast.error(err?.response?.data?.detail || 'Could not save course.'),
  });

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
        <input aria-label="Search courses" placeholder="Search code or title…" value={q} onChange={(e) => setQ(e.target.value)} style={ctrlStyle({ minWidth: 220 })} />
        <Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => {
          setEditing(null); setCode(''); setName(''); setDeptId(departments[0]?.id ? String(departments[0].id) : '1');
          setSemId(meta.semesters?.[0]?.id ? String(meta.semesters[0].id) : '1'); setTotalClasses('45'); setSectionsStr('A, B'); setDrawerOpen(true);
        }}>
          New Course
        </Button>
      </div>

      <DataTable
        loading={isLoading}
        rows={coursesPage.items}
        columns={[
          { key: 'code', label: 'Code' },
          { key: 'name', label: 'Course' },
          { key: 'department_code', label: 'Dept' },
          { key: 'semester_name', label: 'Semester' },
          { key: 'total_classes', label: 'Classes', align: 'right' },
          { key: 'sections', label: 'Sections', render: (v) => (v || []).join(', ') },
          {
            key: 'actions',
            label: '',
            align: 'right',
            render: (_, row) => (
              <Button size="sm" variant="text" onClick={() => {
                setEditing(row); setCode(row.code); setName(row.name); setDeptId(String(row.department_id));
                setSemId(String(row.semester_id)); setTotalClasses(String(row.total_classes)); setSectionsStr((row.sections || []).join(', ')); setDrawerOpen(true);
              }}>
                Edit
              </Button>
            ),
          },
        ]}
      />

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title={editing ? `Edit ${editing.code}` : 'New Course'} width={440}>
        <FormSection divider={false}>
          <Input id="c-code" label="Code" value={code} onChange={(e) => setCode(e.target.value)} />
          <Input id="c-name" label="Title" value={name} onChange={(e) => setName(e.target.value)} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label htmlFor="c-dept" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Department</label>
              <select id="c-dept" value={deptId} onChange={(e) => setDeptId(e.target.value)} style={ctrlStyle({ width: '100%' })}>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="c-sem" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Semester</label>
              <select id="c-sem" value={semId} onChange={(e) => setSemId(e.target.value)} style={ctrlStyle({ width: '100%' })}>
                {(meta.semesters || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>
          <Input id="c-tot" label="Total classes" type="number" value={totalClasses} onChange={(e) => setTotalClasses(e.target.value)} />
          <Input id="c-sec" label="Sections (comma-separated)" value={sectionsStr} onChange={(e) => setSectionsStr(e.target.value)} />
          <Button variant="primary" loading={saveMut.isPending} onClick={() => saveMut.mutate()}>Save</Button>
        </FormSection>
      </Drawer>
    </div>
  );
}

export function AdminAssignmentsSection() {
  const qc = useQueryClient();
  const [courseId, setCourseId] = useState('');
  const [staffUserId, setStaffUserId] = useState('');
  const [staffRole, setStaffRole] = useState('instructor');
  const [mentorId, setMentorId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [mentorCsv, setMentorCsv] = useState('');
  const [pendingRevoke, setPendingRevoke] = useState(null);

  const { data: hub = { course_staff: [], mentor_assignments: [], dean_assignments: [] } } = useQuery({
    queryKey: ['admin-assignments-hub'],
    queryFn: () => adminConsoleApi.getAssignmentsHub().then((r) => r.data),
  });

  const { data: meta = { courses: [], faculty: [] } } = useQuery({
    queryKey: ['admin-meta'],
    queryFn: () => adminApi.getMeta().then((r) => r.data),
  });

  const { data: stuPage = { items: [] } } = useQuery({
    queryKey: ['admin-stu-options'],
    queryFn: () => adminConsoleApi.getUsersPaged({ page: 1, page_size: 100, role: 'student' }).then((r) => r.data),
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['admin-assignments-hub'] });
    qc.invalidateQueries({ queryKey: ['my-permissions'] });
    qc.invalidateQueries({ queryKey: ['my-profile'] });
  };

  return (
    <div>
      {pendingRevoke && (
        <div role="alertdialog" style={{ padding: 12, marginBottom: 14, background: 'var(--watch-bg)', border: '1px solid var(--watch-fg)', borderRadius: 'var(--radius-input)', fontSize: 13 }}>
          <strong>Impact preview:</strong> This removes access for <strong>{pendingRevoke.label}</strong>.
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <Button size="sm" variant="secondary" onClick={() => setPendingRevoke(null)}>Cancel</Button>
            <Button size="sm" variant="danger" onClick={async () => {
              await pendingRevoke.onConfirm();
              setPendingRevoke(null);
              invalidateAll();
              toast.success('Assignment removed.');
            }}>Confirm Removal</Button>
          </div>
        </div>
      )}

      <Section title="Course Staff Assignments">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <select value={courseId} onChange={(e) => setCourseId(e.target.value)} style={ctrlStyle()}>
            <option value="">Course…</option>
            {(meta.courses || []).map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
          </select>
          <select value={staffUserId} onChange={(e) => setStaffUserId(e.target.value)} style={ctrlStyle()}>
            <option value="">Faculty…</option>
            {(meta.faculty || []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <select value={staffRole} onChange={(e) => setStaffRole(e.target.value)} style={ctrlStyle()}>
            <option value="instructor">Instructor</option>
            <option value="trainer">Trainer</option>
            <option value="course_coordinator">Course Coordinator</option>
          </select>
          <Button size="sm" variant="primary" disabled={!courseId || !staffUserId} onClick={async () => {
            await adminConsoleApi.assignCourseStaff({ course_id: Number(courseId), user_id: Number(staffUserId), role: staffRole });
            invalidateAll();
            toast.success('Course staff assigned.');
          }}>Assign</Button>
        </div>
        <DataTable
          rows={hub.course_staff}
          columns={[
            { key: 'course_code', label: 'Course' },
            { key: 'user_name', label: 'Faculty' },
            { key: 'role', label: 'Role' },
            {
              key: 'actions', label: '', align: 'right',
              render: (_, r) => (
                <Button size="sm" variant="text" onClick={() => setPendingRevoke({
                  label: `${r.user_name} from ${r.course_code} (${r.role})`,
                  onConfirm: () => adminConsoleApi.revokeCourseStaff(r.course_id, r.user_id),
                })}>Remove</Button>
              ),
            },
          ]}
        />
      </Section>

      <Section title="Mentor Assignments (Single & CSV Bulk)" divider={false}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <select value={mentorId} onChange={(e) => setMentorId(e.target.value)} style={ctrlStyle()}>
            <option value="">Mentor…</option>
            {(meta.faculty || []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <select value={studentId} onChange={(e) => setStudentId(e.target.value)} style={ctrlStyle()}>
            <option value="">Student…</option>
            {stuPage.items.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.roll_no})</option>)}
          </select>
          <Button size="sm" variant="primary" disabled={!mentorId || !studentId} onClick={async () => {
            await adminConsoleApi.assignMentor(Number(mentorId), Number(studentId));
            invalidateAll();
            toast.success('Mentor assigned.');
          }}>Assign Mentor</Button>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14 }}>
          <textarea
            rows={2}
            value={mentorCsv}
            onChange={(e) => setMentorCsv(e.target.value)}
            placeholder="CSV bulk: mentor_email,student_roll_no"
            style={{ flex: 1, padding: 8, border: '1px solid var(--border)', borderRadius: 'var(--radius-input)', fontFamily: 'var(--font-mono)', fontSize: 12 }}
          />
          <Button size="sm" variant="secondary" disabled={!mentorCsv.trim()} onClick={async () => {
            const r = await adminConsoleApi.bulkMentorsCsv(mentorCsv);
            invalidateAll();
            toast.success(`Assigned ${r.data.assigned} mentor pair(s).`);
          }}>Import CSV</Button>
        </div>

        <DataTable
          rows={hub.mentor_assignments}
          columns={[
            { key: 'mentor_name', label: 'Mentor' },
            { key: 'student_name', label: 'Mentee' },
            { key: 'roll_no', label: 'Roll No' },
            {
              key: 'actions', label: '', align: 'right',
              render: (_, r) => (
                <Button size="sm" variant="text" onClick={() => setPendingRevoke({
                  label: `${r.mentor_name} mentoring ${r.student_name}`,
                  onConfirm: () => adminConsoleApi.revokeMentor(r.mentor_id, r.student_id),
                })}>Remove</Button>
              ),
            },
          ]}
        />
      </Section>
    </div>
  );
}

export function AdminRoomsSection({ departments = [] }) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('60');
  const [roomType, setRoomType] = useState('classroom');
  const [deptId, setDeptId] = useState('');

  const { data: roomsPage = { items: [] }, isLoading } = useQuery({
    queryKey: ['admin-rooms'],
    queryFn: () => adminConsoleApi.getRooms({ page: 1, page_size: 50 }).then((r) => r.data),
  });

  const addMut = useMutation({
    mutationFn: () => adminConsoleApi.createRoom({ name, capacity: Number(capacity), room_type: roomType, department_id: deptId ? Number(deptId) : null }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-rooms'] }); setName(''); toast.success('Room added.'); },
    onError: (err) => toast.error(err?.response?.data?.detail || 'Could not add room.'),
  });

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        <input placeholder="Room name" value={name} onChange={(e) => setName(e.target.value)} style={ctrlStyle()} />
        <input type="number" placeholder="Capacity" value={capacity} onChange={(e) => setCapacity(e.target.value)} style={ctrlStyle({ width: 90 })} />
        <select value={roomType} onChange={(e) => setRoomType(e.target.value)} style={ctrlStyle()}>
          <option value="classroom">Classroom</option>
          <option value="lab">Lab</option>
          <option value="seminar">Seminar</option>
        </select>
        <select value={deptId} onChange={(e) => setDeptId(e.target.value)} style={ctrlStyle()}>
          <option value="">All depts</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
        </select>
        <Button size="sm" variant="primary" disabled={!name.trim()} onClick={() => addMut.mutate()}>Add Room</Button>
      </div>
      <DataTable
        loading={isLoading}
        rows={roomsPage.items}
        columns={[
          { key: 'name', label: 'Room' },
          { key: 'room_type', label: 'Type' },
          { key: 'capacity', label: 'Capacity', align: 'right' },
          { key: 'department_code', label: 'Department', render: (v) => v || 'Shared' },
          {
            key: 'actions', label: '', align: 'right',
            render: (_, r) => (
              <Button size="sm" variant="text" icon={<Trash2 size={13} />} onClick={async () => {
                await adminConsoleApi.deleteRoom(r.id);
                qc.invalidateQueries({ queryKey: ['admin-rooms'] });
                toast.success('Room deleted.');
              }}>Delete</Button>
            ),
          },
        ]}
      />
    </div>
  );
}

function ctrlStyle(extra = {}) {
  return {
    height: 36,
    padding: '0 10px',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-input)',
    background: 'var(--surface)',
    color: 'var(--ink-900)',
    fontSize: 13,
    fontFamily: 'var(--font-sans)',
    ...extra,
  };
}
