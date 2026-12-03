import {
    Box,
    Button,
    FormControl,
    InputAdornment,
    InputLabel,
    MenuItem,
    Paper,
    Select,
    TextField,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RestartAltIcon from '@mui/icons-material/RestartAlt';

/**
 * filters config example:
 * [{ key: 'qaStatus', label: 'QA Status', value: 'all', options: [{ label: 'All', value: 'all' }, { label: 'Pending', value: 'pending' }] }]
 */
export default function FilterBar({
    searchValue = '',
    searchPlaceholder = 'Search...',
    onSearchChange,
    filters = [],
    onFilterChange,
    onReset,
    rightSlot = null,
}) {
    return (
        <Paper
            elevation={0}
            sx={{
                p: 2,
                mb: 2.5,
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 2,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
            }}
        >
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5, flex: 1 }}>
                {onSearchChange && (
                    <TextField
                        size="small"
                        value={searchValue}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder={searchPlaceholder}
                        sx={{ minWidth: 220 }}
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small" color="action" />
                                </InputAdornment>
                            ),
                        }}
                    />
                )}

                {filters.map((f) => (
                    <FormControl key={f.key} size="small" sx={{ minWidth: 160 }}>
                        <InputLabel>{f.label}</InputLabel>
                        <Select
                            label={f.label}
                            value={f.value ?? 'all'}
                            onChange={(e) => onFilterChange?.(f.key, e.target.value)}
                        >
                            {(f.options || []).map((opt) => (
                                <MenuItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                ))}

                {onReset && (
                    <Button
                        size="small"
                        color="secondary"
                        variant="outlined"
                        startIcon={<RestartAltIcon />}
                        onClick={onReset}
                    >
                        Reset
                    </Button>
                )}
            </Box>

            {rightSlot && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>{rightSlot}</Box>}
        </Paper>
    );
}