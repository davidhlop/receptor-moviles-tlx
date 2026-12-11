const winston = require('winston');

class Logger {

	static logger = null;

	constructor() {
		this.logger = this.createLogger();
	}

	static getLogger() {
		if (this.logger == null) {
			this.logger = winston.createLogger({
		      transports: [
		        new winston.transports.Console({
		            format: winston.format.combine(
				      winston.format.colorize(),
				      winston.format.timestamp(),
				      winston.format.align(),
				      winston.format.printf(info => `${info.timestamp} ${info.level}: ${info.message}`)
				    )
		        }),
		      ]
		    });
		}
		return this.logger;
    	
    }
}

module.exports = Logger;