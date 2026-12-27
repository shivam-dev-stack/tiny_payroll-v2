import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import PayrollForm from '../components/PayrollForm';

export default function PayrollCreatePage() {
  const navigate = useNavigate();
  const { workspaceId } = useParams();
  const [showForm, setShowForm] = useState(true);

  const handleSuccess = (payroll) => {
    setShowForm(false);
    navigate(`/workspace/${workspaceId}/payroll/${payroll.payrollRun.id}`);
  };

  const handleCancel = () => {
    navigate(-1);
  };

  return (
    <div>
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 text-brand-600 hover:text-brand-700 mb-6 font-medium"
      >
        <ArrowLeft size={20} />
        Back
      </button>

      <h1 className="text-3xl font-bold text-gray-900 mb-8">Create Payroll Run</h1>

      {showForm ? (
        <div className="bg-white rounded-lg shadow-lg p-4 sm:p-6 lg:p-8 w-full">
          <PayrollForm onSuccess={handleSuccess} onCancel={handleCancel} />
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow p-8 text-center">
          <p className="text-gray-600">Redirecting...</p>
        </div>
      )}
    </div>
  );
}
