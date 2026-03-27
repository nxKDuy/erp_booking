import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { getToken, getUser } from '../services/api';

/**
 * Component bảo vệ route - yêu cầu đăng nhập
 */
const ProtectedRoute = ({ children, requireAdmin = false }) => {
    const location = useLocation();
    const token = getToken();
    const user = getUser();

    // Chưa đăng nhập
    if (!token || !user) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    // Yêu cầu admin nhưng user không phải admin
    if (requireAdmin && user && !user.roles?.includes('ROLE_ADMIN')) {
        return <Navigate to="/" replace />;
    }

    return children;
};

export default ProtectedRoute;
