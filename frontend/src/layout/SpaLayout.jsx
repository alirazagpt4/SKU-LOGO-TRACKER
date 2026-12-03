// src/layout/SpaLayout.jsx
import { useState } from 'react';
import { Box, Toolbar } from '@mui/material';
import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import Footer from './Footer';

export default function SpaLayout() {
    const [sidebarOpen, setSidebarOpen] = useState(true);

    return (
        <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
            <Navbar onToggleSidebar={() => setSidebarOpen((prev) => !prev)} />
            <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

            <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <Toolbar />
                <Box component="main" sx={{ flexGrow: 1, p: 3, bgcolor: 'background.default' }}>
                    <Outlet />
                </Box>
                <Footer />
            </Box>
        </Box>
    );
}