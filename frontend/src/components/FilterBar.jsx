import {
    Box,
    Button,
    FormControl,
    InputAdornment,
    InputLabel,
    MenuItem,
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
        <Box
            sx={{
                mb: 2.5,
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
                        size="medium"
                        value={searchValue}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder={searchPlaceholder}
                        slotProps={{
                            input: {
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                                    </InputAdornment>
                                ),
                            },
                        }}
                        sx={{
                            width: 345,
                            '& .MuiOutlinedInput-root': {
                                height: 56,
                                borderRadius: '12px',
                                bgcolor: 'background.paper',
                                '& fieldset': { borderColor: 'divider' },
                                '&:hover fieldset': { borderColor: 'divider' },
                            },
                            '& .MuiInputBase-input::placeholder': { color: 'text.secondary', opacity: 1 },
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
                            sx={{ borderRadius: '12px', bgcolor: 'background.paper' }}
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
                        sx={{ borderRadius: '12px' }}
                    >
                        Reset
                    </Button>
                )}
            </Box>

            {rightSlot && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>{rightSlot}</Box>}
        </Box>
    );
}