import { useState, useEffect, useRef } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import apiClient from '../api/apiClient';
import toast from 'react-hot-toast';

// Validation schema (matches backend optional fields)
const employeeSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim().email('Invalid email').or(z.literal('')).optional(),
  designation: z.string().trim().optional(),
  baseSalary: z.coerce.number().min(0, 'Base salary cannot be negative'),
  overtimeRate: z.coerce.number().min(0, 'Overtime rate cannot be negative'),
  pan: z.string().trim().optional(),
  uan: z.string().trim().optional(),
  esicId: z.string().trim().optional(),
  bankAccount: z.string().trim().optional(),
  ifsc: z.string().trim().optional(),
  dob: z.string().optional(),
  joiningDate: z.string().optional(),
});

export default function EmployeeForm({ employeeId = null, onSuccess, onCancel }) {
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingEmployee, setIsLoadingEmployee] = useState(!!employeeId);
  const onCancelRef = useRef(onCancel);
  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(employeeSchema),
    defaultValues: {
      name: '',
      email: '',
      designation: '',
      baseSalary: 0,
      overtimeRate: 0,
      pan: '',
      uan: '',
      esicId: '',
      bankAccount: '',
      ifsc: '',
      dob: '',
      joiningDate: new Date().toISOString().split('T')[0],
    },
  });

  // Fetch employee if editing (using ref for onCancel to avoid infinite refetch loops)
  useEffect(() => {
    if (!employeeId) return;
    let active = true;
    const fetchEmployee = async () => {
      setIsLoadingEmployee(true);
      try {
        const response = await apiClient.get(`/api/employees/${employeeId}`);
        if (!active) return;
        const employee = response.data.employee;
        reset({
          name: employee.full_name,
          email: employee.email || '',
          designation: employee.designation || '',
          baseSalary: employee.base_salary,
          overtimeRate: employee.overtime_rate,
          pan: employee.pan || '',
          uan: employee.uan || '',
          esicId: employee.esic_id || '',
          bankAccount: employee.bank_account || '',
          ifsc: employee.ifsc || '',
          dob: employee.dob ? employee.dob.split('T')[0] : '',
          joiningDate: employee.joining_date ? employee.joining_date.split('T')[0] : '',
        });
      } catch (error) {
        if (!active) return;
        console.error('Failed to load employee for editing:', error);
        toast.error('Failed to load employee');
        onCancelRef.current?.();
      } finally {
        if (active) setIsLoadingEmployee(false);
      }
    };

    fetchEmployee();
    return () => {
      active = false;
    };
  }, [employeeId, reset]);

  const onSubmit = async (data) => {
    setIsLoading(true);
    try {
      const payload = {
        fullName: data.name,
        email: data.email || undefined,
        designation: data.designation || undefined,
        baseSalary: data.baseSalary,
        overtimeRate: data.overtimeRate,
        pan: data.pan || undefined,
        uan: data.uan || undefined,
        esicId: data.esicId || undefined,
        bankAccount: data.bankAccount || undefined,
        ifsc: data.ifsc || undefined,
        dob: data.dob || undefined,
        joiningDate: data.joiningDate || undefined,
      };

      if (employeeId) {
        await apiClient.patch(`/api/employees/${employeeId}`, payload);
        toast.success('Employee updated successfully');
      } else {
        await apiClient.post('/api/employees', payload);
        toast.success('Employee added successfully');
        reset();
      }

      onSuccess();
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to save employee';
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoadingEmployee) {
    return <div className="p-6">Loading employee...</div>;
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* Basic Info */}
      <div className="space-y-4">
        <h3 className="font-semibold text-gray-900">Basic Information</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Name *
            </label>
            <Controller
              name="name"
              control={control}
              render={({ field }) => (
                <>
                  <input
                    {...field}
                    type="text"
                    className="input-base"
                    placeholder="John Doe"
                    disabled={isLoading}
                  />
                  {errors.name && (
                    <p className="text-red-500 text-sm mt-1">{errors.name.message}</p>
                  )}
                </>
              )}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email *
            </label>
            <Controller
              name="email"
              control={control}
              render={({ field }) => (
                <>
                  <input
                    {...field}
                    type="email"
                    className="input-base"
                    placeholder="john@example.com"
                    disabled={isLoading}
                  />
                  {errors.email && (
                    <p className="text-red-500 text-sm mt-1">{errors.email.message}</p>
                  )}
                </>
              )}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Designation *
            </label>
            <Controller
              name="designation"
              control={control}
              render={({ field }) => (
                <>
                  <input
                    {...field}
                    type="text"
                    className="input-base"
                    placeholder="Software Engineer"
                    disabled={isLoading}
                  />
                  {errors.designation && (
                    <p className="text-red-500 text-sm mt-1">{errors.designation.message}</p>
                  )}
                </>
              )}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Base Salary (₹) *
            </label>
            <Controller
              name="baseSalary"
              control={control}
              render={({ field }) => (
                <>
                  <input
                    {...field}
                    type="number"
                    className="input-base"
                    placeholder="50000"
                    disabled={isLoading}
                  />
                  {errors.baseSalary && (
                    <p className="text-red-500 text-sm mt-1">{errors.baseSalary.message}</p>
                  )}
                </>
              )}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Overtime Rate (₹/hour) *
            </label>
            <Controller
              name="overtimeRate"
              control={control}
              render={({ field }) => (
                <>
                  <input
                    {...field}
                    type="number"
                    className="input-base"
                    placeholder="500"
                    disabled={isLoading}
                  />
                  {errors.overtimeRate && (
                    <p className="text-red-500 text-sm mt-1">{errors.overtimeRate.message}</p>
                  )}
                </>
              )}
            />
          </div>
        </div>
      </div>

      {/* Statutory Info */}
      <div className="space-y-4">
        <h3 className="font-semibold text-gray-900">Statutory Information</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              PAN
            </label>
            <Controller
              name="pan"
              control={control}
              render={({ field }) => (
                <input
                  {...field}
                  type="text"
                  className="input-base"
                  placeholder="AAAPB1234C"
                  disabled={isLoading}
                />
              )}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              UAN
            </label>
            <Controller
              name="uan"
              control={control}
              render={({ field }) => (
                <input
                  {...field}
                  type="text"
                  className="input-base"
                  placeholder="100XXXXX1234X5"
                  disabled={isLoading}
                />
              )}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              ESIC ID
            </label>
            <Controller
              name="esicId"
              control={control}
              render={({ field }) => (
                <input
                  {...field}
                  type="text"
                  className="input-base"
                  placeholder="0000012345"
                  disabled={isLoading}
                />
              )}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Bank Account
            </label>
            <Controller
              name="bankAccount"
              control={control}
              render={({ field }) => (
                <input
                  {...field}
                  type="text"
                  className="input-base"
                  placeholder="0123456789"
                  disabled={isLoading}
                />
              )}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              IFSC Code
            </label>
            <Controller
              name="ifsc"
              control={control}
              render={({ field }) => (
                <input
                  {...field}
                  type="text"
                  className="input-base"
                  placeholder="SBIN0001234"
                  disabled={isLoading}
                />
              )}
            />
          </div>
        </div>
      </div>

      {/* Dates */}
      <div className="space-y-4">
        <h3 className="font-semibold text-gray-900">Dates</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Date of Birth
            </label>
            <Controller
              name="dob"
              control={control}
              render={({ field }) => (
                <input
                  {...field}
                  type="date"
                  className="input-base"
                  disabled={isLoading}
                />
              )}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Joining Date *
            </label>
            <Controller
              name="joiningDate"
              control={control}
              render={({ field }) => (
                <>
                  <input
                    {...field}
                    type="date"
                    className="input-base"
                    disabled={isLoading}
                  />
                  {errors.joiningDate && (
                    <p className="text-red-500 text-sm mt-1">{errors.joiningDate.message}</p>
                  )}
                </>
              )}
            />
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3 justify-end pt-6 border-t">
        <button
          type="button"
          onClick={onCancel}
          disabled={isLoading}
          className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isLoading}
          className="px-4 py-2 bg-brand-600 text-white rounded-lg font-medium hover:bg-brand-700 disabled:opacity-50"
        >
          {isLoading ? 'Saving...' : employeeId ? 'Update Employee' : 'Add Employee'}
        </button>
      </div>
    </form>
  );
}
