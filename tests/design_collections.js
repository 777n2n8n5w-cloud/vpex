// VPEX regression check (design_collections): every screen, phone and computer, for the Places, Sports, Seasons and
// Styles collections (33 themes). The same checks as tests/design_themes.js, which covers Essentials and Floor.
process.env.DS_COLS = 'places,sports,seasons,styles';
require('./design_themes.js');
