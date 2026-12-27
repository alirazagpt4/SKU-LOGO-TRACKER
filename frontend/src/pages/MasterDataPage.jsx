import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Tab, Tabs } from '@mui/material';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined';
import PageHeaderBanner from '../components/PageHeaderBanner';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/theme';
import ContentTypesPage from './ContentTypesPage';
import UsersPage from './UsersPage';

export default function MasterDataPage() {
    const { isAdmin } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();

    const activeTab = useMemo(() => {
        const raw = searchParams.get('tab');
        if (raw === 'users' && isAdmin) return 'users';
        return 'content-types';
    }, [searchParams, isAdmin]);

    useEffect(() => {
        const raw = searchParams.get('tab');
        if ((raw === 'agencies' || (raw === 'users' && !isAdmin))) {
            setSearchParams({ tab: 'content-types' }, { replace: true });
        }
    }, [searchParams, isAdmin, setSearchParams]);

    const handleTabChange = (_, nextTab) => {
        if (nextTab === 'users' && !isAdmin) return;
        setSearchParams(nextTab === 'content-types' ? {} : { tab: nextTab }, { replace: true });
    };

    return (
        <Box sx={{ width: '100%' }}>
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 2,
                    mb: 2,
                    borderBottom: `1px solid ${tokens.line}`,
                }}
            >
                <Box sx={{ '& > *': { mb: '0 !important', borderBottom: 'none !important' } }}>
                    <PageHeaderBanner
                        title="Master Data"
                        subtitle="Manage content types and user accounts."
                    />
                </Box>

                <Tabs
                    value={activeTab}
                    onChange={handleTabChange}
                    sx={{
                        minHeight: 38,
                        mb: '-1px',
                        flexShrink: 0,
                        '& .MuiTab-root': {
                            minHeight: 38,
                            px: 1.75,
                            textTransform: 'none',
                            fontSize: 13,
                            fontWeight: 500,
                            color: tokens.inkSoft,
                            gap: 0.75,
                        },
                        '& .Mui-selected': {
                            color: tokens.ink,
                            fontWeight: 600,
                        },
                        '& .MuiTabs-indicator': {
                            bgcolor: tokens.accent,
                            height: 2,
                        },
                    }}
                >
                    <Tab
                        value="content-types"
                        label="Content Types"
                        icon={<CategoryOutlinedIcon sx={{ fontSize: 16 }} />}
                        iconPosition="start"
                    />
                    {isAdmin && (
                        <Tab
                            value="users"
                            label="Users"
                            icon={<PeopleAltOutlinedIcon sx={{ fontSize: 16 }} />}
                            iconPosition="start"
                        />
                    )}
                </Tabs>
            </Box>

            {activeTab === 'content-types' && <ContentTypesPage showHeader={false} />}
            {activeTab === 'users' && isAdmin && <UsersPage showHeader={false} />}
        </Box>
    );
}
