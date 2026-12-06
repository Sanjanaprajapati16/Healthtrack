import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Phone, Save, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { EmergencyInfo } from '../types';

function sanitizeTelHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^+\d-]/g, '');
  return cleaned.length >= 3 ? `tel:${cleaned}` : null;
}

export function EmergencyView() {
  const [info, setInfo] = useState<EmergencyInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [medicalNotes, setMedicalNotes] = useState('');
  const [knownAllergies, setKnownAllergies] = useState('');
  const [currentMedications, setCurrentMedications] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactRelationship, setContactRelationship] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<{ emergency: EmergencyInfo }>('/api/emergency')
      .then((res) => {
        if (!active) return;
        const e = res.emergency;
        setInfo(e);
        setFullName(e.full_name ?? '');
        setAge(e.age !== null ? String(e.age) : '');
        setBloodGroup(e.blood_group ?? '');
        setMedicalNotes(e.medical_notes ?? '');
        setKnownAllergies(e.known_allergies ?? '');
        setCurrentMedications(e.current_medications ?? '');
        setContactName(e.contact_name ?? '');
        setContactRelationship(e.contact_relationship ?? '');
        setContactPhone(e.contact_phone ?? '');
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load emergency info.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await apiRequest<{ emergency: EmergencyInfo }>('/api/emergency', {
        method: 'PUT',
        body: JSON.stringify({
          full_name: fullName,
          age: age.trim() ? Number(age) : null,
          blood_group: bloodGroup,
          medical_notes: medicalNotes,
          known_allergies: knownAllergies,
          current_medications: currentMedications,
          contact_name: contactName,
          contact_relationship: contactRelationship,
          contact_phone: contactPhone,
        }),
      });
      setInfo(res.emergency);
      setSuccess('Emergency information saved securely.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update emergency information.');
    } finally {
      setSaving(false);
    }
  };

  const telHref = sanitizeTelHref(info?.contact_phone || contactPhone);

  if (loading) {
    return (
      <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#101D33]" />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0B1E3B] dark:text-white">
            Emergency Details
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Save your blood group, allergies, medicines, and an emergency phone contact.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          <Lock className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
          <span>Private · Only you can see this page</span>
        </div>
      </div>

      {/* Prominent Emergency Contact Card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="flex flex-col justify-between rounded-xl border border-red-200 bg-red-50/60 p-6 dark:border-red-900/60 dark:bg-red-950/25 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2.5 text-red-700 dark:text-red-400">
              <ShieldAlert className="h-5 w-5" />
              <h3 className="font-display text-base font-bold">Emergency Card</h3>
            </div>

            <div className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between border-b border-red-200/70 pb-2 dark:border-red-900/40">
                <span className="text-slate-600 dark:text-slate-300">Patient</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {fullName || 'Not set'} {age ? `(${age} yrs)` : ''}
                </span>
              </div>
              <div className="flex justify-between border-b border-red-200/70 pb-2 dark:border-red-900/40">
                <span className="text-slate-600 dark:text-slate-300">Blood Group</span>
                <span className="font-mono font-bold text-red-700 dark:text-red-400">
                  {bloodGroup || 'Not set'}
                </span>
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Known Allergies
                </span>
                <p className="mt-0.5 text-sm text-slate-900 dark:text-slate-100">
                  {knownAllergies || 'None listed'}
                </p>
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Current Medications
                </span>
                <p className="mt-0.5 text-sm text-slate-900 dark:text-slate-100">
                  {currentMedications || 'None listed'}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-red-200 bg-white p-4 dark:border-red-900/60 dark:bg-[#101D33]">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Primary Emergency Contact
            </p>
            <p className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">
              {contactName || 'No emergency contact saved'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {contactRelationship ? `${contactRelationship} · ` : ''}
              <span className="font-mono">{contactPhone || 'No phone number'}</span>
            </p>

            {telHref ? (
              <a
                href={telHref}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700"
              >
                <Phone className="h-4 w-4" />
                <span>Call Emergency Contact ({contactPhone})</span>
              </a>
            ) : (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Add a contact phone number to enable quick calling on supported devices.
              </p>
            )}
          </div>
        </section>

        {/* Edit Emergency Information Form */}
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101D33] lg:col-span-7"
        >
          <h3 className="font-display text-base font-semibold text-[#0B1E3B] dark:text-white">
            Edit Emergency Details
          </h3>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </div>
          )}

          {success && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>{success}</span>
            </div>
          )}

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Full Name
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Age
              </label>
              <input
                type="number"
                min="1"
                max="130"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Blood Group
              </label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">Select</option>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Known Allergies
              </label>
              <input
                type="text"
                value={knownAllergies}
                onChange={(e) => setKnownAllergies(e.target.value)}
                placeholder="e.g. Penicillin, Peanuts"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Current Medications
              </label>
              <input
                type="text"
                value={currentMedications}
                onChange={(e) => setCurrentMedications(e.target.value)}
                placeholder="List active prescriptions or supplements"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Important Medical Notes
              </label>
              <textarea
                rows={2}
                value={medicalNotes}
                onChange={(e) => setMedicalNotes(e.target.value)}
                placeholder="Key medical history, implants, or care instructions"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-3 border-t border-slate-200 pt-3 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Emergency Contact Person
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Contact Name
              </label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Full name"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Relationship
              </label>
              <input
                type="text"
                value={contactRelationship}
                onChange={(e) => setContactRelationship(e.target.value)}
                placeholder="e.g. Spouse, Parent"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Phone Number
              </label>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+1-555-019-2834"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B1E3B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#132E59] disabled:opacity-60 dark:bg-cyan-600 dark:hover:bg-cyan-500"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Emergency Details'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
