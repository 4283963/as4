require('dotenv').config();

function adminAuth(req, res, next) {
  const apiKey = req.headers['x-admin-api-key'];
  
  if (!apiKey) {
    return res.status(401).json({
      success: false,
      message: 'Admin API key is required'
    });
  }
  
  if (apiKey !== process.env.ADMIN_API_KEY) {
    return res.status(403).json({
      success: false,
      message: 'Invalid admin API key'
    });
  }
  
  next();
}

module.exports = {
  adminAuth
};
