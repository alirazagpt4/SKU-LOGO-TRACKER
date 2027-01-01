import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Tab, Tabs } from '@mui/material';
import CategoryOutlinedIcon from '@mui/icons-material/CategoryOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined';
import { useAuth } from '../context/AuthContext';
import { tokens } from '../theme/theme';
import ArticleMasterTab from './ArticleMasterTab';
import ContentTypesPage from './ContentTypesPage';
import UsersPage from './UsersPage';

const VALID_TABS = new Set(['content-types', 'articles', 'users']);

export default function MasterDataPage() {
    const { isAdmin } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();

    const activeTab = useMemo(() => {
        const raw = searchParams.get('tab');
        if (raw === 'users' && isAdmin) return 'users';
        if (raw === 'articles') return 'articles';
        return 'content-types';
    }, [searchParams, isAdmin]);

    useEffect(() => {
        const raw = searchParams.get('tab');
        if (!raw) return;
        if (raw === 'agencies' || (raw === 'users' && !isAdmin) || !VALID_TABS.has(raw)) {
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
                    justifyContent: 'flex-start',
                    mb: 2,
                    borderBottom: `1px solid ${tokens.line}`,
                }}
            >
                <Tabs
                    value={activeTab}
                    onChange={handleTabChange}
                    sx={{
                        minHeight: 40,
                        mb: '-1px',
                        '& .MuiTab-root': {
                            minHeight: 40,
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
                    <Tab
                        value="articles"
                        label="Article Master"
                        icon={<Inventory2OutlinedIcon sx={{ fontSize: 16 }} />}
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
            {activeTab === 'articles' && <ArticleMasterTab />}
            {activeTab === 'users' && isAdmin && <UsersPage showHeader={false} />}
        </Box>
    );
}
