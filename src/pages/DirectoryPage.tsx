import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Eye,
  KeyRound,
  Search,
  Share2,
  User,
  Users,
  X,
} from 'lucide-react';
import { DepartmentFilter, DepartmentFilterRow } from '../components/DepartmentFilterRow';
import { DIGITAL_EMPLOYEES_ROSTER } from '../data/employeeRoster';
import { PEOPLE } from '../data/mockData';
import { Department, PersonProfile, ProcessScope } from '../types/console';
import { pluralize } from '../utils/format';

interface DirectoryPageProps {
  processScope: ProcessScope;
  initialPersonId?: string | null;
  tourTargetId?: string;
  onClearInitialPersonId?: () => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
}

const DEPARTMENTS_ORDER: Department[] = [
  'Procurement',
  'Accounts payable',
  'Finance',
  'Trade compliance',
  'Operations',
  'Oversight',
];

function getPersonDepartment(person: PersonProfile): Department {
  const lower = `${person.role} ${person.scope} ${person.name}`.toLowerCase();
  if (
    lower.includes('category') ||
    lower.includes('procurement') ||
    lower.includes('buyer') ||
    lower.includes('supplier master')
  ) {
    return 'Procurement';
  }
  if (lower.includes('ap lead') || lower.includes('accounts payable')) {
    return 'Accounts payable';
  }
  if (
    lower.includes('controller') ||
    lower.includes('finance') ||
    lower.includes('chief financial officer') ||
    lower.includes('cfo')
  ) {
    return 'Finance';
  }
  if (lower.includes('trade compliance')) {
    return 'Trade compliance';
  }
  if (
    lower.includes('inventory') ||
    lower.includes('supply planner') ||
    lower.includes('data steward') ||
    lower.includes('receiving clerk') ||
    lower.includes('operations')
  ) {
    return 'Operations';
  }
  return 'Oversight';
}

export const DirectoryPage: React.FC<DirectoryPageProps> = ({
  processScope,
  initialPersonId,
  tourTargetId,
  onClearInitialPersonId,
  onOpenEmployeeProfile,
}) => {
  const [selectedDept, setSelectedDept] = useState<DepartmentFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPerson, setSelectedPerson] = useState<PersonProfile | null>(null);

  useEffect(() => {
    if (tourTargetId === 'tour-directory-trade-compliance') {
      setSelectedDept('All');
      setSearchQuery('');
    }
  }, [tourTargetId]);

  useEffect(() => {
    if (!initialPersonId) return;
    const matched = PEOPLE.find((p) => p.id === initialPersonId) ?? null;
    if (matched) {
      setSelectedPerson(matched);
    }
  }, [initialPersonId]);

  const closeDrawer = () => {
    setSelectedPerson(null);
    onClearInitialPersonId?.();
  };

  const groupedData = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return DEPARTMENTS_ORDER.map((dept) => {
      if (selectedDept !== 'All' && selectedDept !== dept) {
        return { department: dept, peopleWithReports: [], unassignedEmployees: [] };
      }

      const deptPeople = PEOPLE.filter((p) => getPersonDepartment(p) === dept);
      const deptEmployees = DIGITAL_EMPLOYEES_ROSTER.filter((e) => e.department === dept);

      const filteredEmployees = deptEmployees.filter((e) => {
        if (processScope === 'all') return true;
        if (e.process === 'all') return true;
        return e.process === processScope;
      });

      const filteredPeople = deptPeople.filter((p) => {
        if (processScope === 'all') return true;
        if (!p.lockedProcess) return true;
        return p.lockedProcess === processScope;
      });

      const visiblePeopleIds = new Set(filteredPeople.map((p) => p.id));

      const personNodeMap = new Map<
        string,
        {
          person: PersonProfile;
          reportingEmployees: typeof DIGITAL_EMPLOYEES_ROSTER;
          reportingPeople: {
            person: PersonProfile;
            reportingEmployees: typeof DIGITAL_EMPLOYEES_ROSTER;
          }[];
        }
      >();

      filteredPeople.forEach((person) => {
        const reportingEmps = filteredEmployees.filter((emp) => {
          const empRepName = emp.reportsTo.toLowerCase();
          const pName = person.name.toLowerCase();
          const pId = person.id.toLowerCase();
          return (
            empRepName.includes(pName) ||
            pName.includes(empRepName) ||
            (emp.reportsToPersonId && emp.reportsToPersonId.toLowerCase() === pId)
          );
        });

        personNodeMap.set(person.id, {
          person,
          reportingEmployees: reportingEmps,
          reportingPeople: [],
        });
      });

      const topLevelNodes: Array<{
        person: PersonProfile;
        reportingEmployees: typeof DIGITAL_EMPLOYEES_ROSTER;
        reportingPeople: {
          person: PersonProfile;
          reportingEmployees: typeof DIGITAL_EMPLOYEES_ROSTER;
        }[];
      }> = [];

      filteredPeople.forEach((person) => {
        const node = personNodeMap.get(person.id)!;
        if (person.reportsToPersonId && visiblePeopleIds.has(person.reportsToPersonId)) {
          personNodeMap.get(person.reportsToPersonId)!.reportingPeople.push({
            person: node.person,
            reportingEmployees: node.reportingEmployees,
          });
        } else {
          topLevelNodes.push(node);
        }
      });

      const assignedEmpIds = new Set(
        Array.from(personNodeMap.values()).flatMap((p) =>
          p.reportingEmployees.map((e) => e.id)
        )
      );
      const unassignedEmps = filteredEmployees.filter((e) => !assignedEmpIds.has(e.id));

      const matchesPerson = (p: PersonProfile) =>
        !query ||
        p.name.toLowerCase().includes(query) ||
        p.role.toLowerCase().includes(query) ||
        p.scope.toLowerCase().includes(query);

      const matchesEmp = (emp: (typeof DIGITAL_EMPLOYEES_ROSTER)[number]) =>
        !query ||
        emp.title.toLowerCase().includes(query) ||
        emp.brief.toLowerCase().includes(query) ||
        emp.steps.some((st) => st.toLowerCase().includes(query)) ||
        emp.department.toLowerCase().includes(query);

      const searchFiltered = topLevelNodes
        .map(({ person, reportingEmployees, reportingPeople }) => {
          const personMatches = matchesPerson(person);
          const matchingEmps = reportingEmployees.filter(matchesEmp);
          const matchingSubPeople = reportingPeople
            .map((sub) => {
              const subMatches = matchesPerson(sub.person);
              const subMatchingEmps = sub.reportingEmployees.filter(matchesEmp);
              if (personMatches || subMatches || subMatchingEmps.length > 0) {
                return {
                  person: sub.person,
                  reportingEmployees:
                    (personMatches || subMatches) && !query
                      ? sub.reportingEmployees
                      : subMatchingEmps,
                };
              }
              return null;
            })
            .filter(Boolean) as {
            person: PersonProfile;
            reportingEmployees: typeof DIGITAL_EMPLOYEES_ROSTER;
          }[];

          if (personMatches || matchingEmps.length > 0 || matchingSubPeople.length > 0) {
            return {
              person,
              reportingEmployees: personMatches && !query ? reportingEmployees : matchingEmps,
              reportingPeople: matchingSubPeople,
            };
          }
          return null;
        })
        .filter(Boolean) as Array<{
        person: PersonProfile;
        reportingEmployees: typeof DIGITAL_EMPLOYEES_ROSTER;
        reportingPeople: {
          person: PersonProfile;
          reportingEmployees: typeof DIGITAL_EMPLOYEES_ROSTER;
        }[];
      }>;

      const matchingUnassigned = unassignedEmps.filter(matchesEmp);

      return {
        department: dept,
        peopleWithReports: searchFiltered,
        unassignedEmployees: matchingUnassigned,
      };
    }).filter(
      (g) => g.peopleWithReports.length > 0 || g.unassignedEmployees.length > 0
    );
  }, [processScope, selectedDept, searchQuery]);

  const totalEmployeesCount = useMemo(() => {
    return DIGITAL_EMPLOYEES_ROSTER.filter((e) => {
      if (processScope === 'all') return true;
      if (e.process === 'all') return true;
      return e.process === processScope;
    }).length;
  }, [processScope]);

  const totalPeopleCount = useMemo(() => {
    return PEOPLE.filter((p) => {
      if (processScope === 'all') return true;
      if (!p.lockedProcess) return true;
      return p.lockedProcess === processScope;
    }).length;
  }, [processScope]);

  return (
    <div className="space-y-5">
      {/* Intro, Counts, Search & Department Filter Card */}
      <section className="wc-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="text-[15px] max-w-3xl wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            People and digital employees across Norvik Technologies, grouped by department with reporting lines and operational scope.
          </p>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="wc-badge-data inline-flex items-center gap-1.5">
              <Users size={14} style={{ color: 'var(--wc-navy-muted)' }} aria-hidden="true" />
              <span>{pluralize(totalPeopleCount, 'person', 'people')}</span>
            </span>
            <span className="wc-badge-data inline-flex items-center gap-1.5">
              <Bot size={14} style={{ color: 'var(--wc-navy-muted)' }} aria-hidden="true" />
              <span>{pluralize(totalEmployeesCount, 'digital employee')}</span>
            </span>
          </div>
        </div>

        <div className="relative">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--wc-navy-muted)' }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by person, digital employee, role, or step..."
            aria-label="Search directory"
            className="w-full pl-10 pr-9 py-2.5 text-[14px] wc-control"
            style={{
              backgroundColor: 'var(--wc-card)',
              border: '1px solid var(--wc-border-strong)',
              color: 'var(--wc-navy)',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
              style={{ color: 'var(--wc-navy-muted)' }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        <DepartmentFilterRow value={selectedDept} onChange={setSelectedDept} />
      </section>

      {/* Grouped Department Listings */}
      <div className="space-y-5">
        {groupedData.length === 0 ? (
          <section className="wc-card p-8 text-center space-y-2">
            <Users size={26} className="mx-auto" style={{ color: 'var(--wc-navy-muted)' }} />
            <p className="text-[15px]" style={{ color: 'var(--wc-navy-muted)' }}>
              No people or digital employees matched your filter criteria.
            </p>
          </section>
        ) : (
          groupedData.map(({ department, peopleWithReports, unassignedEmployees }) => {
            const deptPeopleCount = peopleWithReports.reduce(
              (acc, p) => acc + 1 + p.reportingPeople.length,
              0
            );
            const deptDigitalCount =
              peopleWithReports.reduce(
                (acc, p) =>
                  acc +
                  p.reportingEmployees.length +
                  p.reportingPeople.reduce((subAcc, sub) => subAcc + sub.reportingEmployees.length, 0),
                0
              ) + unassignedEmployees.length;
            return (
              <section
                key={department}
                data-tour={
                  department === 'Trade compliance'
                    ? 'tour-directory-trade-compliance'
                    : undefined
                }
                className="wc-card overflow-hidden"
              >
                {/* Department Header */}
                <div
                  className="px-5 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-2"
                  style={{
                    backgroundColor: 'var(--wc-surface-subtle)',
                    borderBottom: '1px solid var(--wc-border)',
                  }}
                >
                  <h2 className="font-display text-[18px] font-medium">{department}</h2>
                  <span className="text-[13px] font-medium tabular-nums" style={{ color: 'var(--wc-navy-muted)' }}>
                    {pluralize(deptPeopleCount, 'person', 'people')} ·{' '}
                    {pluralize(deptDigitalCount, 'digital employee')}
                  </span>
                </div>

                {/* People & Indented Reporting People + Digital Employees */}
                <div className="divide-y" style={{ borderColor: 'var(--wc-border)' }}>
                  {peopleWithReports.map(({ person, reportingEmployees, reportingPeople }) => (
                    <div key={person.id} className="p-4 sm:p-5 space-y-3 min-w-0">
                      {/* Person Row (Clickable to open side drawer) */}
                      <button
                        type="button"
                        onClick={() => setSelectedPerson(person)}
                        className="w-full text-left group flex flex-wrap items-center justify-between gap-3 p-3 wc-control hover:bg-[var(--wc-hover)] transition-colors cursor-pointer min-w-0"
                        style={{ border: '1px solid transparent' }}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div
                            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 font-medium text-[13px]"
                            style={{
                              backgroundColor: 'var(--wc-card)',
                              border: '1px solid var(--wc-border-strong)',
                              color: 'var(--wc-navy)',
                            }}
                          >
                            {person.initials}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span className="text-[15px] font-medium group-hover:underline underline-offset-4 wc-wrap-anywhere">
                                {person.name}
                              </span>
                              <span className="wc-badge-data inline-flex items-center gap-1">
                                <User size={12} aria-hidden="true" />
                                <span>{person.role}</span>
                              </span>
                            </div>
                            <div className="text-[13px] wc-wrap-anywhere mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
                              {person.scope}
                            </div>
                          </div>
                        </div>

                        <span className="inline-flex items-center gap-1 text-[13px] font-medium shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
                          <span>Details</span>
                          <ChevronRight size={16} />
                        </span>
                      </button>

                      {/* Indented Reporting People (e.g. Controller reporting to CFO) */}
                      {reportingPeople.length > 0 && (
                        <div
                          className="ml-4 sm:ml-10 pl-4 space-y-3 pt-1"
                          style={{ borderLeft: '2px solid var(--wc-border)' }}
                        >
                          <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                            Reporting to {person.name}:
                          </div>
                          <div className="space-y-3">
                            {reportingPeople.map((sub) => (
                              <div key={sub.person.id} className="space-y-2.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedPerson(sub.person)}
                                  className="w-full text-left group flex flex-wrap items-center justify-between gap-3 p-3 wc-control hover:bg-[var(--wc-hover)] transition-colors cursor-pointer min-w-0"
                                  style={{ border: '1px solid var(--wc-border)' }}
                                >
                                  <div className="flex items-center gap-3 min-w-0 flex-1">
                                    <div
                                      className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 font-medium text-[12px]"
                                      style={{
                                        backgroundColor: 'var(--wc-card)',
                                        border: '1px solid var(--wc-border-strong)',
                                        color: 'var(--wc-navy)',
                                      }}
                                    >
                                      {sub.person.initials}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                                        <span className="text-[15px] font-medium group-hover:underline underline-offset-4 wc-wrap-anywhere">
                                          {sub.person.name}
                                        </span>
                                        <span className="wc-badge-data inline-flex items-center gap-1">
                                          <User size={12} aria-hidden="true" />
                                          <span>{sub.person.role}</span>
                                        </span>
                                      </div>
                                      <div className="text-[13px] wc-wrap-anywhere mt-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
                                        {sub.person.scope}
                                      </div>
                                    </div>
                                  </div>
                                  <span className="inline-flex items-center gap-1 text-[13px] font-medium shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
                                    <span>Details</span>
                                    <ChevronRight size={16} />
                                  </span>
                                </button>

                                {sub.reportingEmployees.length > 0 && (
                                  <div
                                    className="ml-4 sm:ml-8 pl-4 space-y-2 pt-0.5"
                                    style={{ borderLeft: '2px solid var(--wc-border)' }}
                                  >
                                    <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                                      Reporting to {sub.person.name}:
                                    </div>
                                    <div className="space-y-2">
                                      {sub.reportingEmployees.map((emp) => {
                                        const isLive = emp.state === 'Live';
                                        return (
                                          <button
                                            key={emp.id}
                                            type="button"
                                            onClick={() => onOpenEmployeeProfile(emp.id)}
                                            className="w-full text-left group p-3.5 wc-tile-cream hover:bg-[var(--wc-hover)] transition-colors cursor-pointer flex flex-wrap items-center justify-between gap-3 min-w-0"
                                          >
                                            <div className="space-y-1.5 min-w-0 flex-1">
                                              <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-[15px] font-medium group-hover:underline underline-offset-4 wc-wrap-anywhere">
                                                  {emp.title}
                                                </span>
                                                <span className="wc-badge-data inline-flex items-center gap-1">
                                                  <Bot size={12} style={{ color: 'var(--wc-navy-muted)' }} aria-hidden="true" />
                                                  <span>Digital employee</span>
                                                </span>
                                                {isLive ? (
                                                  <span className="wc-badge">
                                                    <span className="wc-dot wc-dot-sage" aria-hidden="true" />
                                                    <span>Live</span>
                                                  </span>
                                                ) : (
                                                  <span
                                                    className="wc-badge"
                                                    style={{
                                                      border: '1px dashed var(--wc-border-dashed)',
                                                      color: 'var(--wc-navy-muted)',
                                                      fontWeight: 400,
                                                    }}
                                                  >
                                                    Designed
                                                  </span>
                                                )}
                                              </div>
                                              <p className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                                                {emp.brief}
                                              </p>
                                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                                {emp.steps.map((st) => (
                                                  <span
                                                    key={st}
                                                    className="text-[11px] font-mono px-2 py-0.5 wc-control"
                                                    style={{
                                                      backgroundColor: 'var(--wc-surface-subtle)',
                                                      border: '1px solid var(--wc-border)',
                                                      color: 'var(--wc-navy)',
                                                    }}
                                                  >
                                                    {st}
                                                  </span>
                                                ))}
                                              </div>
                                            </div>
                                            <span className="inline-flex items-center gap-1 text-[13px] font-medium group-hover:underline underline-offset-4 shrink-0">
                                              <span>View profile</span>
                                              <ExternalLink size={14} />
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Indented Reporting Digital Employees */}
                      {reportingEmployees.length > 0 && (
                        <div
                          className="ml-4 sm:ml-10 pl-4 space-y-2.5 pt-1"
                          style={{ borderLeft: '2px solid var(--wc-border)' }}
                        >
                          <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                            Reporting to {person.name}:
                          </div>
                          <div className="space-y-2">
                            {reportingEmployees.map((emp) => {
                              const isLive = emp.state === 'Live';
                              return (
                                <button
                                  key={emp.id}
                                  type="button"
                                  onClick={() => onOpenEmployeeProfile(emp.id)}
                                  className="w-full text-left group p-3.5 wc-tile-cream hover:bg-[var(--wc-hover)] transition-colors cursor-pointer flex flex-wrap items-center justify-between gap-3 min-w-0"
                                >
                                  <div className="space-y-1.5 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-[15px] font-medium group-hover:underline underline-offset-4 wc-wrap-anywhere">
                                        {emp.title}
                                      </span>

                                      <span className="wc-badge-data inline-flex items-center gap-1">
                                        <Bot size={12} style={{ color: 'var(--wc-navy-muted)' }} aria-hidden="true" />
                                        <span>Digital employee</span>
                                      </span>

                                      {isLive ? (
                                        <span className="wc-badge">
                                          <span className="wc-dot wc-dot-sage" aria-hidden="true" />
                                          <span>Live</span>
                                        </span>
                                      ) : (
                                        <span
                                          className="wc-badge"
                                          style={{
                                            border: '1px dashed var(--wc-border-dashed)',
                                            color: 'var(--wc-navy-muted)',
                                            fontWeight: 400,
                                          }}
                                        >
                                          Designed
                                        </span>
                                      )}

                                      {emp.isShared && (
                                        <span className="wc-badge-data inline-flex items-center gap-1">
                                          <Share2 size={12} aria-hidden="true" />
                                          <span>Shared</span>
                                        </span>
                                      )}
                                    </div>

                                    <p className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                                      {emp.brief}
                                    </p>

                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                      {emp.steps.map((st) => (
                                        <span
                                          key={st}
                                          className="text-[11px] font-mono px-2 py-0.5 wc-control"
                                          style={{
                                            backgroundColor: 'var(--wc-surface-subtle)',
                                            border: '1px solid var(--wc-border)',
                                            color: 'var(--wc-navy)',
                                          }}
                                        >
                                          {st}
                                        </span>
                                      ))}
                                    </div>
                                  </div>

                                  <span className="inline-flex items-center gap-1 text-[13px] font-medium group-hover:underline underline-offset-4 shrink-0">
                                    <span>View profile</span>
                                    <ExternalLink size={14} />
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  {unassignedEmployees.length > 0 && (
                    <div className="p-4 sm:p-5 space-y-2.5">
                      <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                        Digital employees in {department}:
                      </div>
                      {unassignedEmployees.map((emp) => (
                        <button
                          key={emp.id}
                          type="button"
                          onClick={() => onOpenEmployeeProfile(emp.id)}
                          className="w-full text-left p-3.5 wc-tile-cream hover:bg-[var(--wc-hover)] transition-colors cursor-pointer flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="text-[15px] font-medium wc-wrap-anywhere">{emp.title}</span>
                            <span className="wc-badge-data inline-flex items-center gap-1">
                              <Bot size={12} style={{ color: 'var(--wc-navy-muted)' }} aria-hidden="true" />
                              <span>Digital employee</span>
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[13px] font-medium underline underline-offset-4 shrink-0">
                            <span>View profile</span>
                            <ExternalLink size={14} />
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            );
          })
        )}
      </div>

      {/* Person Detail Side Drawer */}
      {selectedPerson && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Details for ${selectedPerson.name}`}
        >
          <div
            className="fixed inset-0"
            style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
            onClick={closeDrawer}
          />
          <aside
            className="relative z-10 w-full max-w-md h-full overflow-y-auto p-5 sm:p-6 flex flex-col gap-5"
            style={{
              backgroundColor: 'var(--wc-card)',
              borderLeft: '1px solid var(--wc-border-strong)',
              boxShadow: 'var(--wc-shadow-drawer)',
            }}
          >
            {/* Drawer Header */}
            <div
              className="flex items-start justify-between gap-3 pb-4"
              style={{ borderBottom: '1px solid var(--wc-border)' }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-11 h-11 rounded-full flex items-center justify-center font-semibold text-[15px] shrink-0"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    border: '1px solid var(--wc-border-strong)',
                    color: 'var(--wc-navy)',
                  }}
                >
                  {selectedPerson.initials}
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-[20px] font-medium wc-wrap-anywhere">
                    {selectedPerson.name}
                  </h3>
                  <div className="text-[13px] capitalize wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    {selectedPerson.role} · {getPersonDepartment(selectedPerson)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close person panel"
                className="p-2 wc-btn-outline cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Scope & Role details */}
            <div className="space-y-4 text-[14px]">
              <div className="space-y-1">
                <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                  Scope of responsibility
                </div>
                <p className="font-medium leading-relaxed wc-wrap-anywhere">{selectedPerson.scope}</p>
              </div>

              <div className="space-y-1.5">
                <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                  Access level &amp; permissions
                </div>
                <div
                  className="p-3.5 wc-control space-y-1"
                  style={{
                    backgroundColor: 'var(--wc-surface-subtle)',
                    border: '1px solid var(--wc-border)',
                  }}
                >
                  <div className="font-medium flex items-center gap-1.5">
                    <KeyRound size={15} style={{ color: 'var(--wc-navy-muted)' }} />
                    <span>{selectedPerson.accessLevel}</span>
                  </div>
                  <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                    {selectedPerson.permissions}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[12px] font-medium flex items-center gap-1.5" style={{ color: 'var(--wc-navy-muted)' }}>
                  <Eye size={15} />
                  <span>What this person sees</span>
                </div>
                <p className="wc-tile-cream p-3 text-[13px] leading-relaxed wc-wrap-anywhere">
                  {selectedPerson.sees}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="text-[12px] font-medium flex items-center gap-1.5" style={{ color: 'var(--wc-navy-muted)' }}>
                  <CheckCircle2 size={15} />
                  <span>What this person does</span>
                </div>
                <p className="wc-tile-cream p-3 text-[13px] leading-relaxed wc-wrap-anywhere">
                  {selectedPerson.does}
                </p>
              </div>

              <div className="space-y-1">
                <div className="text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
                  Last active
                </div>
                <div className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
                  {selectedPerson.lastActive}
                </div>
              </div>
            </div>

            {/* Reporting People & Digital Employees Section */}
            {(() => {
              const reportingPeople = PEOPLE.filter(
                (p) => p.reportsToPersonId === selectedPerson.id
              );
              const reporting = DIGITAL_EMPLOYEES_ROSTER.filter((emp) => {
                const rep = emp.reportsTo.toLowerCase();
                const pName = selectedPerson.name.toLowerCase();
                const pId = selectedPerson.id.toLowerCase();
                return (
                  rep.includes(pName) ||
                  pName.includes(rep) ||
                  (emp.reportsToPersonId && emp.reportsToPersonId.toLowerCase() === pId)
                );
              });

              if (reportingPeople.length === 0 && reporting.length === 0) return null;

              return (
                <div className="pt-4 space-y-3" style={{ borderTop: '1px solid var(--wc-border)' }}>
                  {reportingPeople.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[13px] font-medium">
                        People reporting to {selectedPerson.name} ({pluralize(reportingPeople.length, 'person', 'people')})
                      </div>
                      <div className="space-y-2">
                        {reportingPeople.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => setSelectedPerson(sub)}
                            className="w-full text-left p-3 wc-tile-cream hover:bg-[var(--wc-hover)] transition-colors cursor-pointer flex items-center justify-between gap-2 text-[13px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <User size={15} className="shrink-0" style={{ color: 'var(--wc-navy-muted)' }} />
                              <span className="font-medium wc-wrap-anywhere">{sub.name}</span>
                              <span className="wc-badge-data capitalize shrink-0">{sub.role}</span>
                            </div>
                            <ChevronRight size={15} className="shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {reporting.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[13px] font-medium">
                        Digital employees reporting to {selectedPerson.name} ({pluralize(reporting.length, 'role')})
                      </div>
                      <div className="space-y-2">
                        {reporting.map((emp) => (
                          <button
                            key={emp.id}
                            type="button"
                            onClick={() => {
                              closeDrawer();
                              onOpenEmployeeProfile(emp.id);
                            }}
                            className="w-full text-left p-3 wc-tile-cream hover:bg-[var(--wc-hover)] transition-colors cursor-pointer flex items-center justify-between gap-2 text-[13px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Bot size={15} className="shrink-0" style={{ color: 'var(--wc-navy-muted)' }} />
                              <span className="font-medium wc-wrap-anywhere">{emp.title}</span>
                              <span className="wc-badge-data shrink-0">{emp.state}</span>
                            </div>
                            <ExternalLink size={15} className="shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </aside>
        </div>
      )}
    </div>
  );
};
