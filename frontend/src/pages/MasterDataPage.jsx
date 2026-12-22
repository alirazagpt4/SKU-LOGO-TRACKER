import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Tab, Tabs } from '@mui/material';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import PageHeaderBanner from '../components/PageHeaderBanner';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/theme';
import AgenciesPage from './AgenciesPage';
import ContentTypesPage from './ContentTypesPage';

export default function MasterDataPage() {
    const { isAdmin } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();

    const activeTab = useMemo(() => {
        const raw = searchParams.get('tab');
        if (raw === 'content-types' && isAdmin) return 'content-types';
        return 'agencies';
    }, [searchParams, isAdmin]);

    useEffect(() => {
        if (searchParams.get('tab') === 'content-types' && !isAdmin) {
            setSearchParams({}, { replace: true });
        }
    }, [searchParams, isAdmin, setSearchParams]);

    const handleTabChange = (_, nextTab) => {
        if (nextTab === 'content-types' && !isAdmin) return;
        setSearchParams(nextTab === 'agencies' ? {} : { tab: nextTab }, { replace: true });
    };

    return (
        <Box sx={{ width: '100%' }}>
            <PageHeaderBanner
                title="Master Data"
                subtitle="Manage agencies, rate cards, and deliverable content types."
            />

            <Box sx={{ borderBottom: `1px solid ${tokens.line}`, mb: 2.5 }}>
                <Tabs
                    value={activeTab}
                    onChange={handleTabChange}
                    sx={{
                        minHeight: 42,
                        '& .MuiTab-root': {
                            minHeight: 42,
                            px: 2,
                            textTransform: 'none',
                            fontSize: 13.5,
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
                        value="agencies"
                        label="Agencies"
                        icon={<BusinessOutlinedIcon sx={{ fontSize: 16 }} />}
                        iconPosition="start"
                    />
                    {isAdmin && (
                        <Tab
                            value="content-types"
                            label="Content Types"
                            icon={<CategoryOutlinedIcon sx={{ fontSize: 16 }} />}
                            iconPosition="start"
                        />
                    )}
                </Tabs>
            </Box>

            {activeTab === 'agencies' ? (
                <AgenciesPage showHeader={false} />
            ) : (
                <ContentTypesPage showHeader={false} />
            )}
        </Box>
    );
}
